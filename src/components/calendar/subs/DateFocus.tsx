import type {ReactNode} from 'react';
import type {Dayjs} from 'dayjs';
import {ReloadOutlined} from '@ant-design/icons';
import {useCalendarViewContext} from '../../../hooks/calender/CalendarViewContext.tsx';
import {dateFocus,observation} from '../../../weather/dateFocus.ts';
import {ageLabel,type WeatherData} from '../../../weather/model.ts';

interface Props {
  date:Dayjs;
  clock:number;
  data:WeatherData|null;
  actions:ReactNode;
  busy:boolean;
  failed:boolean;
  stale:boolean;
  air?:number|null;
  source:string;
  disabled:boolean;
  retry:()=>void;
}

export default function DateFocus({date,clock,data,actions,busy,failed,stale,air,source,disabled,retry}:Props) {
  const {headerProps:{selectedLunar:lunar}}=useCalendarViewContext();
  const info=dateFocus(date,clock,data);
  const old=stale || failed || !data?.forecastFetchedAt;
  const summary=observation(data,old?undefined:air);
  const status=summary ? (old?'上次实况':'今日实况') : busy?'正在获取实况'
    : failed?'实况获取失败':'今日实况暂缺';
  return (
    <div className="date-focus">
      <div className="df-card" aria-live="polite" aria-atomic="true">
        <div className="df-year">{date.year()} 年 · {info.weekday}</div>
        <strong className="df-day">{date.format('M月D日')}</strong>
        <div className="df-lunar">农历{lunar.getMonthInChinese()}月{lunar.getDayInChinese()}{info.event && ' · '+info.event}</div>
        {info.holidayText && <strong className="df-holiday" data-kind={info.kind}>{info.holidayText}</strong>}
        <div className="df-offset">{info.offset<0?'已过去':'还有'} <b>{Math.abs(info.offset)}</b> 天</div>
        <div className="df-limit">{busy&&!data&&info.offset>0?'正在获取预报…':info.note}</div>
      </div>
      <div className="df-live">
        <div><strong>{status}</strong>{actions}</div>
        {summary && <b>{summary}</b>}
      </div>
      <div className="cw-glance-bottom">
        <span>{source}{failed?' · 更新失败':''}{data?.forecastFetchedAt && !failed ? ' · '+ageLabel(data.forecastFetchedAt,clock):''}</span>
        <button type="button" onClick={retry} disabled={disabled} aria-label="刷新天气"><ReloadOutlined/></button>
      </div>
    </div>
  );
}
