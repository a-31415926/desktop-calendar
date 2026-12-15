import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import {getCalendarHoliday} from '../utils/calendar/calendarHolidays.ts';
import {getSelectedFestivalsWithJieQi,weekdayNames} from '../utils/calendar/calendarFestivals.ts';
import {holidayDayIndex,monthDayLabel} from './dateNotice.ts';
import {dateKey,number,weatherCode,type WeatherData} from './model.ts';

export function dateFocus(date:Dayjs,clock:number,data:WeatherData|null) {
  const key=date.format('YYYY-MM-DD');
  const offset=date.startOf('day').diff(dayjs(dateKey(clock)),'day');
  const holiday=getCalendarHoliday(date);
  const festivals=getSelectedFestivalsWithJieQi(date);
  const name=holiday?.name;
  const event=festivals.filter(f=>!name || (f!==name && f!==name+'节')).join(' · ');
  const holidayText=holiday?.kind==='work' ? name+'调休上班'
    : holiday ? name+'假期第 '+holidayDayIndex(date)+' 天' : '';
  const daily=data?.forecast?.daily;
  const end=daily?.time?.filter(t=>/^\d{4}-\d{2}-\d{2}$/.test(t)).sort().pop();
  const note=offset<0?'暂无历史天气'
    : data?.forecast?.sectionErrors?.daily?'每日预报获取失败'
    : end && key>end ? '暂无该日预报 · 目前更新至 '+monthDayLabel(end) : '暂无该日预报';
  return {offset,weekday:weekdayNames[date.day()],event,kind:holiday?.kind,holidayText,note};
}

export function observation(data:WeatherData|null,aqi?:number|null) {
  const current=data?.forecast?.current;
  if(!current || data?.forecast?.sectionErrors?.current)return '';
  const temp=current.temperature_2m;
  const label=weatherCode(current.weather_code ?? -1)[0];
  const text=[label!=='暂无数据' && label, Number.isFinite(temp) && number(temp,'°')].filter(Boolean).join(' ');
  return text && Number.isFinite(aqi) ? text+' · AQI '+number(aqi) : text;
}
