import type { Dayjs } from 'dayjs';
import type { ReactNode } from 'react';
import {
  number, probabilityLabel, weatherCode,
  type WeatherData,
} from '../../../weather/model.ts';
import type {selectedForecast} from '../../../weather/selectedForecast.ts';

interface CalendarWeatherHeroProps { selected:ReturnType<typeof selectedForecast>; loading:boolean; selectedDate: Dayjs; data: WeatherData | null; error: string; actions: ReactNode; stale: boolean }

export default function CalendarWeatherHero({ selected, loading, selectedDate, data, error, actions, stale }: CalendarWeatherHeroProps) {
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
    : failed ? '天气获取失败' : end && selectedKey>end ? '超出预报范围' : '暂无天气数据';
  const emptyNote = isPast || loading ? '' : needsSetup ? '请在天气设置中配置和风天气'
    : failed ? '请稍后刷新或检查天气设置' : end && selectedKey>end ? `预报已更新至 ${Number(end.slice(5,7))}月${Number(end.slice(8))}日` : '';

  const split=dayIndex>=0&&(daily?.probability_day?.[dayIndex]!=null||daily?.probability_night?.[dayIndex]!=null);
  return (
    <section className="calendar-weather-hero" aria-label={selectedDate.format('M月D日')+'天气 · '+displayCondition}>
      <div className="wh-content">
        <div className="wh-eyebrow">
          {actions}
          <span>{stale?'旧数据':isToday?'':isPast?'历史日期':available?'白天最高':'预报'}</span>
        </div>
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
        {rainNow?.active&&<div className="wh-rain-source">{rainNow.source}</div>}
      </div>
    </section>
  );
}

