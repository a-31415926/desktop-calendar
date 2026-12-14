import type { Dayjs } from 'dayjs';
import type { ReactNode } from 'react';
import {
  number, probabilityLabel, weatherCode, weatherIntensity, precipitationMotion,
  type WeatherData,
} from '../../../weather/model.ts';
import './calendarWeatherHero.css';
import type {selectedForecast} from '../../../weather/selectedForecast.ts';

function localMinutes(value?: string): number | null {
  if (!value) return null;
  const match = value.match(/T(\d{2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function shanghaiMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? 12);
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? 0);
  return hour * 60 + minute;
}

interface CalendarWeatherHeroProps { selected:ReturnType<typeof selectedForecast>; loading:boolean; selectedDate: Dayjs; children: ReactNode; data: WeatherData | null; clock: number; error: string; actions: ReactNode; stale: boolean }

export default function CalendarWeatherHero({ selected, loading, selectedDate, children, data, clock, error, actions, stale }: CalendarWeatherHeroProps) {
  const selectedKey = selectedDate.format('YYYY-MM-DD');
  const {available,isToday,isPast,rainNow,high,low,probability,index:dayIndex}=selected;
  const daily = data?.forecast?.daily;
  const hasDayForecast = dayIndex >= 0 && !isPast;
  const current = data?.forecast?.current;
  const code = selected.code ?? -1;
  const condition = weatherCode(code)[0];
  const scene = selected.scene;
  const intensity = weatherIntensity(code);
  const currentTemp = isToday ? current?.temperature_2m : high;
  const end = daily?.time.filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)).sort().pop();
  const needsSetup = data?.provider==='qweather'&&!data.qweatherConfigured;
  const failed = !!error || (isToday ? data?.forecast?.sectionErrors?.current : data?.forecast?.sectionErrors?.daily);
  const displayCondition = available ? rainNow?.label??condition
    : isPast ? '暂无历史天气' : loading ? '正在获取天气…' : needsSetup ? '待连接天气'
    : failed ? '天气获取失败' : end && selectedKey>end ? '超出预报范围' : '暂无天气数据';
  const emptyNote = isPast || loading ? '' : needsSetup ? '请在天气设置中配置和风天气'
    : failed ? '请稍后刷新或检查天气设置' : end && selectedKey>end ? `预报已更新至 ${Number(end.slice(5,7))}月${Number(end.slice(8))}日` : '';

  // Only today's weather uses the real current daylight state.
  // A selected future date represents its daily (daytime) forecast; do not
  // misleadingly render tomorrow as night just because it is night now.
  let night = false;
  if (isToday) {
    if (current && current.is_day >= 0) {
      night = current.is_day === 0;
    } else {
      const nowMinutes = shanghaiMinutes(new Date(clock));
      const sunrise = hasDayForecast ? localMinutes(daily?.sunrise[dayIndex]) : null;
      const sunset = hasDayForecast ? localMinutes(daily?.sunset[dayIndex]) : null;
      night = sunrise != null && sunset != null
        ? nowMinutes < sunrise || nowMinutes >= sunset
        : nowMinutes < 6 * 60 || nowMinutes >= 18 * 60;
    }
  }

  const wet = scene === 'rain' || scene === 'storm';
  const motion = precipitationMotion(code, available);
  const particleCount = motion.count;
  const particles = Array.from({ length: particleCount }, (_, index) => index);
  const clouded = ['cloud', 'cloud-sun', 'rain', 'storm', 'snow', 'fog'].includes(scene);
  const sunny = scene === 'sun';

  return (
    <section
      className={`calendar-weather-hero wh-scene-${scene} ${night ? 'wh-night' : 'wh-day'} wh-intensity-${intensity}${[300,301,350,351].includes(code)?' wh-showers':''}`}
      aria-label={`${selectedDate.format('M月D日')}天气：${displayCondition}`}
    >
      {available && scene!=="neutral" && <div className="wh-atmosphere" key={`${selectedKey}-${scene}-${night}-${intensity}`} aria-hidden="true">
        <div className="wh-sky-glow" />
        {sunny && !night && <div className="wh-sun" />}
        {night && <><div className="wh-moon" /><i className="wh-star wh-star-a" /><i className="wh-star wh-star-b" /><i className="wh-star wh-star-c" /><i className="wh-star wh-star-d" /></>}
        {clouded && <><div className="wh-cloud wh-cloud-back" /><div className="wh-cloud wh-cloud-front" /></>}
        {scene === 'fog' && <><div className="wh-fog-band wh-fog-a" /><div className="wh-fog-band wh-fog-b" /></>}
        {particleCount > 0 && (
          <div className={`wh-particles ${wet ? 'wh-rain-particles' : 'wh-snow-particles'}`}>
            {particles.map(index => (
              <span
                className="wh-particle"
                key={index}
                style={{
                  left: `${(index * 37 + 7) % 97}%`,
                  animationDelay: `-${((index * 13) % 29) / 10}s`,
                  animationDuration: `${motion.seconds * (0.85 + (index % 5) * 0.075)}s`,
                }}
              />
            ))}
          </div>
        )}
        {scene === 'storm' && available && <div className="wh-lightning" />}
      </div>}
      <div className="wh-header-slot">{children}</div>
      <div className="wh-content" key={`${selectedKey}-${scene}-${night}`}>
        <div className="wh-eyebrow">
          <span>{stale ? '缓存天气 · ' : ''}{isToday ? '当前附近天气' : isPast ? `${selectedDate.format('M月D日')} · 历史日期` : `${selectedDate.format('M月D日')}预报`}</span>
          {actions}
        </div>
        <div className="wh-primary">
          <strong>{displayCondition}</strong>
          {available && currentTemp!=null && <span className="wh-temperature">{number(currentTemp, '°')}</span>}
          {!isToday && hasDayForecast && <span className="wh-temp-range">/ {number(low, '°')}</span>}
        </div>
        <div className="wh-meta">
          {!available ? emptyNote : isToday
            ? [current?.apparent_temperature!=null && '体感 '+number(current.apparent_temperature,'°'),
               high!=null && low!=null && '最高 '+number(high,'°')+' / 最低 '+number(low,'°')].filter(Boolean).join(' · ')
            : probability!=null ? (data?.provider==='qweather'?'昼夜最高降水概率 ':'当日降水概率 ')+probabilityLabel(probability) : '白天预报 · 最高 / 最低'}
        </div>
        {rainNow?.active&&<div className="wh-rain-source">{rainNow.source}</div>}
      </div>
    </section>
  );
}

