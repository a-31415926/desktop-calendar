import type { Dayjs } from 'dayjs';
import type { ReactNode } from 'react';
import {
  number, probabilityLabel, weatherCode,
  type WeatherData,
} from '../../../weather/model.ts';
import type {selectedForecast} from '../../../weather/selectedForecast.ts';

interface CalendarWeatherHeroProps { selected:ReturnType<typeof selectedForecast>; loading:boolean; selectedDate: Dayjs; data: WeatherData | null; error: string; actions: ReactNode; stale: boolean; failureTitle?: string; notice?: string; badgeOverride?: string }

export default function CalendarWeatherHero({ selected, loading, selectedDate, data, error, actions, stale, failureTitle, notice, badgeOverride }: CalendarWeatherHeroProps) {
  const selectedKey = selectedDate.format('YYYY-MM-DD');
  const {available,isToday,isPast,rainNow,high,low,probability,index:dayIndex}=selected;
  const daily = data?.forecast?.daily;
  const current = data?.forecast?.current;
  const code = selected.code ?? -1;
  const condition = weatherCode(code)[0];
  const currentTemp = isToday ? current?.temperature_2m : high;
  const end = daily?.time.filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)).sort().pop();
  const needsSetup = data?.provider==='qweather'&&!data.qweatherConfigured;
  const failed = !!error || (isToday ? data?.forecast?.sectionErrors?.current : data?.forecast?.sectionErrors?.daily);
  const displayCondition = available ? rainNow?.label??condition
    : isPast ? '暂无历史天气' : loading ? '正在获取天气…' : needsSetup ? '待连接天气'
    : failed ? (failureTitle || '天气获取失败') : end && selectedKey>end ? '超出预报范围' : '暂无天气数据';
  const emptyNote = isPast || loading || failed ? '' : needsSetup ? '请在天气设置中配置和风天气'
    : end && selectedKey>end ? `预报已更新至 ${Number(end.slice(5,7))}月${Number(end.slice(8))}日` : '';
  // 右侧不再常驻「天气」字样；只在这天有状态需要说明时显示徽标。
  const badge = badgeOverride ?? (isPast ? '历史日期' : failed ? '更新失败' : stale ? '数据已过期' : isToday ? '' : `${selectedDate.format('M月D日')}预报`);
  const badgeTone = failed || stale ? 'warn' : 'muted';

  const split=dayIndex>=0&&(daily?.probability_day?.[dayIndex]!=null||daily?.probability_night?.[dayIndex]!=null);
  return (
    <section className="calendar-weather-hero" data-stale={stale || undefined} aria-label={selectedDate.format('M月D日')+'天气 · '+displayCondition}>
      <div className="wh-content">
        <div className="wh-eyebrow wh-place-row">
          {actions}
          {badge && <span className="wh-badge" data-tone={badgeTone}>{badge}</span>}
        </div>
        {notice && <div className="cw-date-notice" role="status">{notice}</div>}
        <div className="wh-primary" aria-live="polite" aria-atomic="true">
          <strong data-long={displayCondition.length>4||undefined}>{displayCondition}</strong>
          {available && currentTemp!=null && <span className="wh-temperature">{number(currentTemp, '°')}</span>}
        </div>
        <div className="wh-meta">
          {!available ? emptyNote : isToday
            ? [current?.apparent_temperature!=null && '体感 '+number(current.apparent_temperature,'°'),
               high!=null && low!=null && '最高 '+number(high,'°')+' / 最低 '+number(low,'°')].filter(Boolean).join(' · ')
            : [low!=null?'最低 '+number(low,'°'):'',!split&&probability!=null?(data?.provider==='qweather'?'昼夜最高降水 ':'降水 ')+probabilityLabel(probability):''].filter(Boolean).join(' · ')}
        </div>
      </div>
    </section>
  );
}
