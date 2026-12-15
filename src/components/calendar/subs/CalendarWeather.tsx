import { EnvironmentOutlined, ReloadOutlined, CloseOutlined } from '@ant-design/icons';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Dayjs } from 'dayjs';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ageLabel, number, timeLabel, weatherCode, dateKey, timestamp, probabilityLabel,
  type Settings, type SettingsResponse, type WeatherData,
} from '../../../weather/model.ts';
import { localAir, extraIsFresh, chineseAirBand } from '../../../weather/extras.ts';
import {weatherAttention,weatherDataIssues} from '../../../weather/calendarWeather.ts';
import type {selectedForecast} from '../../../weather/selectedForecast.ts';
import {panelDetails} from '../../../weather/panelDetails.ts';
import {dayWeatherFacts,uvIndexLabel} from '../../../weather/dayWeatherFacts.ts';
import {temperaturePoints} from '../../../weather/sky.ts';
import {windFacts} from '../../../weather/windFacts.ts';
import CalendarWeatherHero from './CalendarWeatherHero.tsx';
import './calendarWeather.css';

function isHourlyNight(time:string,forecast:WeatherData['forecast']|undefined){
  const at=timestamp(time);
  if(!Number.isFinite(at))return false;
  const daily=forecast?.daily;
  const day=daily?.time.indexOf(dateKey(at))??-1;
  const rise=timestamp(daily?.sunrise[day]||''),set=timestamp(daily?.sunset[day]||'');
  if(Number.isFinite(rise)&&Number.isFinite(set)&&rise<set)return at<rise||at>=set;
  const h=new Date(at+8*3600000).getUTCHours();
  return h<6||h>=18;
}

const call = <T,>(name: string, args?: Record<string, unknown>): Promise<T> => invoke<T>(name, args);

type WeatherGlyphProps = { code: number; size?: number; night?: boolean; animated?: boolean };
function WeatherGlyph({ code, size = 30, night = false, animated = false }: WeatherGlyphProps) {
  const type = weatherCode(code)[1];
  const sun = type === 'sun' || type === 'cloud-sun';
  const cloud = type !== 'sun';
  const wet = type === 'rain' || type === 'storm';
  const snow = type === 'snow';
  return (
    <svg viewBox="0 0 56 56" width={size} height={size} role="img"
      aria-label={weatherCode(code)[0]} className={'cw-icon cw-icon-' + type + (animated ? ' cw-icon-live' : '')}>
      {sun && (night
        ? <path className="cw-moon" d="M20 6a13 13 0 1 0 15 18A14 14 0 0 1 20 6Z" fill="#eed6a0" />
        : <g className="cw-sun-rays">
            <g stroke="#e6b04f" strokeWidth="2.5" strokeLinecap="round">
              <path d="M23 2v5m0 31v5M2 23h5m31 0h5M8 8l4 4m22 22 4 4M38 8l-4 4M12 34l-4 4" />
            </g>
            <circle cx="23" cy="23" r="11" fill="#f6c467" />
          </g>)}
      {cloud && <>
        <path className="cw-cloud-back" d="M17 33h26c5.5 0 9-3.3 9-8s-3.6-8-8-8c-2-8-7-12-14-12-7.5 0-13 5-14 12C9 17 5 21 5 26c0 4 4.5 7 12 7Z"
          transform="translate(0 5) scale(.95)" fill="#c8dceb" opacity=".65"/>
        <path className="cw-cloud-front" d="M13 38h29c5.7 0 9-4.2 9-9s-4-9-9-9h-2c-2.2-7.5-8-11.4-15-11.4-7.5 0-12.5 5-14.2 11.7-5.3.6-8 4.6-8 8.7C2.8 34 6.4 38 13 38Z"
          fill="#e1edf7" stroke="#83a7c4" strokeWidth="2" strokeLinejoin="round"/>
      </>}
      {wet && <g className="cw-rain-lines" stroke="#4d99cf" strokeWidth="2.5" strokeLinecap="round">
        <path className="cw-drop cw-drop-1" d="M14 43l-3 6"/>
        <path className="cw-drop cw-drop-2" d="M28 43l-3 6"/>
        <path className="cw-drop cw-drop-3" d="M42 43l-3 6"/>
      </g>}
      {snow && <g className="cw-snowflakes" fill="#82b7d5">
        <circle className="cw-flake cw-flake-1" cx="15" cy="46" r="2.3"/>
        <circle className="cw-flake cw-flake-2" cx="27" cy="49" r="2.1"/>
        <circle className="cw-flake cw-flake-3" cx="41" cy="45" r="2.2"/>
      </g>}
      {type === 'storm' && <path className="cw-lightning" d="M30 36l-7 12h6l-3 7 15-15h-9l3-4Z" fill="#ecb44b"/>}
      {type === 'fog' && <g className="cw-fog-lines" stroke="#90aabc" strokeWidth="2.5" strokeLinecap="round">
        <path d="M11 44h33M16 50h23"/>
      </g>}
    </svg>
  );
}

interface CalendarWeatherProps {
  selectedDate: Dayjs;
  selected: ReturnType<typeof selectedForecast>;
  data: WeatherData|null;
  setData: (data:WeatherData|null)=>void;
  clock: number;
  setClock: (now:number)=>void;
}
export default function CalendarWeather({ selectedDate, selected, data, setData, clock, setClock }: CalendarWeatherProps) {
  const root = useRef<HTMLElement | null>(null);
  const forecastStrip=useRef<HTMLDivElement|null>(null);
  const [hourStart,setHourStart]=useState(0);
  const selectedKey=selectedDate.format('YYYY-MM-DD');
  useEffect(()=>{forecastStrip.current?.scrollTo({left:0});setHourStart(0);},[selectedKey]);
  const currentSettings = useRef<Settings | null>(null);
  const lastRequest = useRef(0);
  const [config, setConfig] = useState<SettingsResponse | null>(null);
  const [saving,setSaving]=useState(false);
  const savingRef=useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [clearKey, setClearKey] = useState(false);
  const [apiKey, setApiKey] = useState('');

  const retrieve = useCallback(async (settings: Settings, force = false) => {
    if(savingRef.current)return;
    const request = ++lastRequest.current;
    setBusy(true);
    try {
      const result = await call<WeatherData>('weather_fetch', { index: settings.selected, force });
      if (request === lastRequest.current) { setClock(Date.now()); setData(result); setError(''); }
    } catch (e) {
      if (request === lastRequest.current) setError(String(e));
    } finally {
      if (request === lastRequest.current) setBusy(false);
    }
  }, [setData,setClock]);

  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    const reloadSettings = () => {
      if(savingRef.current)return;
      const request=++lastRequest.current;
      void call<SettingsResponse>('weather_settings').then(result => {
      if (!alive||request!==lastRequest.current)return;
      setData(null);
      currentSettings.current = result.settings;
      setConfig(result);
      void retrieve(result.settings);
      }).catch(e => { if (alive&&request===lastRequest.current) {setBusy(false);setError(String(e));} });
    };
    reloadSettings();
    const settingsChanged=listen('weather-settings-changed',reloadSettings).catch(()=>()=>{});

    const timer = window.setInterval(() => {
      setClock(Date.now());
      if (!document.hidden && currentSettings.current) void retrieve(currentSettings.current);
    }, 60000);
    const listening = listen('calendar-popup-show', () => {
      setEditing(false);
      setClock(Date.now());
      if (currentSettings.current) void retrieve(currentSettings.current);
    }).catch(() => () => {});
    return () => {
      alive = false;
      lastRequest.current++;
      window.clearInterval(timer);
      void listening.then(stop => stop());
      void settingsChanged.then(stop => stop());
    };
  }, [retrieve,setClock]);

  useEffect(() => {
    if (!editing) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setEditing(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {event.preventDefault();event.stopPropagation();setEditing(false);}
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeEscape);
    };
  }, [editing]);

  const save = async (settings: Settings, key?: string) => {
    if(savingRef.current)return;
    savingRef.current=true;
    setSaving(true);
    const request=++lastRequest.current;
    setBusy(false);
    try {
      const result = await call<SettingsResponse>('weather_save_settings', { settings, apiKey: key ?? null });
      if(request!==lastRequest.current)return;
      currentSettings.current = result.settings;
      setConfig(result);
      setDraft(result.settings);
      setApiKey(''); setClearKey(false);
      setEditing(false);
      setData(null);
      savingRef.current=false;
      void retrieve(result.settings, true);
    } catch (e) { setError(String(e)); }
    finally { savingRef.current=false;setSaving(false); }
  };
  const openSettings = () => {
    if (!config) return;
    setDraft(structuredClone(config.settings));
    setApiKey('');
    setClearKey(false);
    setError('');
    setEditing(true);
  };
  useEffect(() => {
    const open = () => openSettings();
    window.addEventListener('calendar-open-weather-settings', open);
    return () => window.removeEventListener('calendar-open-weather-settings', open);
  }, [config]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft) void save(draft, clearKey ? '' : apiKey.trim() || undefined);
  };

  const {hours,rainNow}=selected;
  const curve=temperaturePoints(hours);
  const daily=data?.forecast?.daily;
  const dayRain=daily?.probability_day?.[selected.index],nightRain=daily?.probability_night?.[selected.index];
  const split=!selected.isToday&&selected.available&&(dayRain!=null||nightRain!=null);
  const inCurrentHour=(time:string)=>selected.isToday&&timestamp(time)<=clock&&timestamp(time)>clock-3600000;
  const heading=hourStart>0&&hours[hourStart]
    ? dateKey(timestamp(hours[hourStart].time)).slice(5).replace('-','/')+' '+timeLabel(hours[hourStart].time)+' 起'
    : !selected.isToday ? selectedDate.format('M月D日')+'逐小时'
    : hours.length>=6&&!inCurrentHour(hours[0].time)?'未来六小时':'逐小时预报';
  const details=panelDetails(data,selectedDate.format('YYYY-MM-DD'),clock);
  const facts=dayWeatherFacts(data,selectedDate.format('YYYY-MM-DD'),clock);
  const wind=windFacts(facts?.wind,facts?.today?data?.forecast?.current?.wind_scale:null,facts?.today?data?.forecast?.current?.wind_direction:null);
  const stale = !!data?.forecast && (!!data.forecastError || clock - data.forecastFetchedAt * 1000 > 45 * 60000);
  const provider = data?.provider ?? config?.settings.provider ?? 'qweather';
  const source = provider === 'qweather' ? '和风天气' : 'Open-Meteo · CC BY 4.0';
  const attention=selected.isToday?weatherAttention(data,clock):null;
  const showAttention=attention && !(attention.kind==='attention'&&attention.title==='未来两小时预计有降雨');
  const dataIssues=weatherDataIssues(data,clock,selected.isToday);
  const timestamps=data?.forecast?.fetchedAt;
  const updated=timestamps ? [
    timestamps.current && '实况 '+timeLabel(timestamps.current),
    timestamps.hourly && '逐小时 '+timeLabel(timestamps.hourly),
    timestamps.daily && '每日 '+timeLabel(timestamps.daily),
  ].filter(Boolean).join(' · ') : '';
  const issue = error || data?.forecastError || data?.saveError;
  /** 唯一关键降水结论：本地实况 / 本地短时预报 / 周边雷达三路信号互不覆盖。 */
  const rainBlock = selected.isToday && data?.qweatherConfigured ? (() => {
    if (rainNow?.active) {
      return {tone:'observed', title:`本地实况 · 当前${rainNow.label}`, note: rainNow.nowcast ? `短时预报：预计持续至约 ${timeLabel(rainNow.nowcast.until / 1000)}` : ''};
    }
    if (rainNow?.nowcast) {
      return {tone:'forecast', title:`本地预报 · ${rainNow.nowcast.text}`, note:`实况为${rainNow.observed.label} · ${timeLabel(rainNow.nowcast.from / 1000)}–${timeLabel(rainNow.nowcast.until / 1000)}`};
    }
    if (rainNow?.nearby) {
      return {tone: rainNow.nearby.etaCertain ? 'near-amber' : 'near', title:'附近雷达有雨带', note:'当前位置暂未监测到降雨；是否移来及到达时间仍需观察'};
    }
    return {tone:'dry', title: details.rain, note: details.rainNote};
  })() : null;

  return (
    <section className="calendar-weather cw-unified" ref={root} data-weather-card data-weather-panel aria-label="公司、宿舍和老家天气">
      <CalendarWeatherHero selected={selected} loading={busy&&!data} selectedDate={selectedDate} data={data} error={issue || ''} stale={stale} actions={
        <div className="cw-actions">
          <label className="cw-place-picker"><EnvironmentOutlined/><select aria-label="天气地点" value={config?.settings.selected??0} disabled={!config||saving} onChange={event=>{if(config){void save({...config.settings,selected:Number(event.target.value)});}}}>
            {config?config.settings.locations.map((place,index)=><option key={index} value={index}>{place.name}</option>):<option>地点</option>}
          </select></label>
        </div>
      }/>
      <div className="cw-glance" data-busy-layout={!!(showAttention||(dataIssues.length&&selected.isToday))||undefined} data-daily-only={!selected.isToday&&selected.available&&!hours.length||undefined}>
        {split&&<div className="cw-periods" aria-label="昼夜降水概率">
          <div><span>白天降水概率</span><b>{probabilityLabel(dayRain)}</b></div>
          <div><span>夜间降水概率</span><b>{probabilityLabel(nightRain)}</b></div>
        </div>}
        {attention && showAttention && (
          <div className={'cw-glance-alert cw-glance-alert-'+attention.kind} title={attention.title+' · '+attention.detail} role="status">
            <span className="cw-glance-alert-mark">{attention.kind==='official'?'⚠':'●'}</span>
            <span>{attention.kind==='official'?'官方预警 · ':!selected.isToday?'今日提醒 · ':''}{attention.title}</span>
          </div>
        )}
        {!selected.isPast && dataIssues.length>0 && (selected.available||hours.length>0) && (
          <div className="cw-glance-status" role="status">数据状态 · {dataIssues.join(' · ')}</div>
        )}
        {selected.isToday&&data?.qweatherConfigured&&rainBlock&&<div className="cw-rain-block" data-rain-tone={rainBlock.tone} data-rain-wet={details.wetRain}><p className="cw-rain-summary">{rainBlock.title}</p>{rainBlock.note&&<p className="cw-rain-note">{rainBlock.note}</p>}</div>}
        {selected.isToday && data?.qweatherConfigured && provider==='qweather' && (() => {
          const air=localAir(data?.extras?.air);
          const fresh=extraIsFresh(data?.extras?.air,clock,60*60000);
          const band=chineseAirBand(air);
          return <div className={'cw-glance-air'+(!fresh?' is-stale':'')} data-aqi-risk={band.risk} title={[air?.primaryPollutant?.name,details.pollutants].filter(Boolean).join(' · ')}>
            <span className="cw-glance-label">{air?.primaryPollutant?.name&&air.aqi!=null&&air.aqi>100?air.primaryPollutant.name:'空气质量'}</span>
            <strong>{air ? `AQI ${number(air.aqi)} · ${band.label}` : '数据暂缺'}</strong>
            <span className="cw-air-particles">{details.pollutants}</span>

            {air && !fresh && <span className="cw-glance-stale">旧数据</span>}
          </div>;
        })()}
        {facts&&<div className={"cw-day-facts"+(facts.today?"":" cw-day-facts-future")} aria-label={`${selectedDate.format('M月D日')}天气要点`}>
          {(facts.today||facts.uv!=null)&&<div className="cw-fact-uv" title={`采用中国天气网五档强度。${facts.uvProtection.tip}`}><span className="cw-fact-label"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="4"/><path d="M10 1v2m0 14v2M1 10h2m14 0h2M3.6 3.6 5 5m10 10 1.4 1.4M3.6 16.4 5 15M15 5l1.4-1.4"/></svg>{facts.today?'当前紫外线':'当日最高UV'}</span><strong className="cw-uv-protection" data-uv-risk={facts.uvProtection.risk}>{facts.uv!=null?`${uvIndexLabel(facts.uv)} · ${facts.uvProtection.strength}`:facts.uvProtection.label}</strong>
            <p className="cw-uv-guidance">{facts.uvStale?<span>旧UV · </span>:null}{facts.showUvMax&&<span className="cw-uv-maximum">今日最高 {uvIndexLabel(facts.uvMax)}<br/></span>}{facts.uvProtection.guidance}</p>
          </div>}
          {(facts.today||wind.level!=null)&&<div className="cw-fact-wind" data-wind-risk={wind.risk} title={`${wind.observation}。${wind.speed!=null?`风速 ${number(wind.speed,' km/h')}。`:''}${wind.advice}`}>
            <span className="cw-fact-label"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 18V2m0 2 12 1v6L4 9m4-5v6m4-5v6M2 18h5"/></svg>{facts.today?'当前风况':'当日最大风力'}</span>
            <strong className="cw-wind-level">{wind.direction&&facts.today?wind.direction+' · ':''}{wind.level!=null?wind.level+'级':'数据暂缺'}</strong>
            {wind.level!=null&&<p className="cw-wind-advice">{wind.level<=3?wind.observation.split('，')[0]:wind.advice}</p>}
          </div>}
        </div>}
        {hours.length>0?<div className="cw-glance-forecast" title={timestamps?.hourly?"逐小时预报 · "+timeLabel(timestamps.hourly)+" 获取":undefined}>
          <div className="cw-glance-heading"><span>{heading}</span><span className="cw-hour-controls" hidden={hours.length<=6}>{stale?'旧预报':null}<button type="button" disabled={hourStart<=0} aria-label="前六小时" onClick={()=>forecastStrip.current?.scrollBy({left:-forecastStrip.current.clientWidth,behavior:'smooth'})}>‹</button><button type="button" disabled={hourStart+6>=hours.length} aria-label="后六小时" onClick={()=>forecastStrip.current?.scrollBy({left:forecastStrip.current.clientWidth,behavior:'smooth'})}>后续 ›</button></span></div>
          <div className="cw-glance-hours" ref={forecastStrip} onScroll={event=>setHourStart(Math.max(0,Math.round(event.currentTarget.scrollLeft/(event.currentTarget.clientWidth/6))))} tabIndex={0} aria-label="逐小时天气，横向滚动查看后续时段">
            {hours.map((h,i)=>(
              <div className="cw-glance-hour" key={h.time}>
                <span>{inCurrentHour(h.time)?"本小时":timeLabel(h.time)}</span>
                <WeatherGlyph code={h.code} size={23} night={isHourlyNight(h.time,data?.forecast)}/>
                <strong>{number(h.temp,'°')}</strong>
                {hours.length>1&&<svg className="cw-curve" viewBox="0 0 40 22" preserveAspectRatio="none" aria-hidden="true">
                  {curve[i] && <>
                    {curve[i].before!=null&&<line x1="0" y1={curve[i].before} x2="20" y2={curve[i].y}/>}
                    {curve[i].after!=null&&<line x1="20" y1={curve[i].y} x2="40" y2={curve[i].after}/>}
                    <circle cx="20" cy={curve[i].y} r="2.6"/>
                  </>}
                </svg>}
                {h.probability!=null && <small title="降水概率" aria-label={"降水概率 "+probabilityLabel(h.probability)}>{probabilityLabel(h.probability)}</small>}
              </div>
            ))}
          </div>
        </div>:selected.available&&!data?.forecast?.sectionErrors?.hourly&&<p className="cw-glance-empty">{selected.empty}</p>}
        {!selected.isToday&&selected.available&&!hours.length&&selected.high!=null&&selected.low!=null&&
          <div className="cw-range"><span>昼夜温差</span><strong>{number(selected.high-selected.low,'°')}</strong></div>}
        {details.sun&&<div className="cw-sun-times"><span>日出 <strong>{details.sun.rise}</strong></span><span>日落 <strong>{details.sun.set}</strong></span></div>}
        <div className="cw-glance-bottom">
          <span title={updated?'获取时间 · '+updated:undefined}>{source} · {ageLabel(data?.forecastFetchedAt ?? 0,clock)}</span>
          <button type="button" onClick={()=>{if(config)void retrieve(config.settings,true)}} disabled={busy||saving||!config} aria-label="刷新天气" title="刷新天气"><ReloadOutlined/></button>
        </div>
      </div>
      {editing && draft && (
        <div className="cw-settings-overlay" role="dialog" aria-label="天气设置">
          <form className="cw-settings" onSubmit={submit}>
            <div className="cw-settings-heading">
              <strong>天气设置</strong>
              <button type="button" onClick={() => setEditing(false)} aria-label="关闭设置"><CloseOutlined /></button>
            </div>
            <p className="cw-helper">地点为参考坐标，可以按需修改。</p>
            {draft.locations.map((l, i) => (
              <div className="cw-place-editor" key={i}>
                <label>地点<input required maxLength={16} value={l.name} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, name: e.target.value } : v) })}/></label>
                <label>经度<input required type="number" step="any" min="-180" max="180" value={l.longitude} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, longitude: e.target.valueAsNumber } : v) })}/></label>
                <label>纬度<input required type="number" step="any" min="-90" max="90" value={l.latitude} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, latitude: e.target.valueAsNumber } : v) })}/></label>
                <label>说明<input maxLength={80} value={l.description} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v,n) => n === i ? { ...v, description: e.target.value } : v) })}/></label>
              </div>
            ))}
            {draft.locations.length < 5 && <button type="button" className="cw-add-place" onClick={() => setDraft({ ...draft, locations: [...draft.locations, { name: '其他地点', description: '可自行修改坐标', latitude: 31.23, longitude: 121.47 }] })}>＋ 添加地点</button>}
            <label>天气服务<select value={draft.provider} onChange={e => setDraft({ ...draft, provider: e.target.value as Settings['provider'] })}><option value="qweather">和风天气（中国服务商，默认）</option><option value="open-meteo">Open-Meteo（可选）</option></select></label>
            <p className="cw-helper">和风天气用于当前、逐小时、多日及短时降雨。请填写自己账户的 Host 和 API Key，接口权限、费用和额度以账户为准。</p>
            <label>和风 API Host<input placeholder="xxx.qweatherapi.com" value={draft.host} onChange={e => setDraft({ ...draft, host: e.target.value })}/></label>
            <label>API Key<input type="password" autoComplete="new-password"
              placeholder={config?.hasKey ? '已加密保存，留空不修改' : '填写你的真实 API Key'}
              value={apiKey} onChange={e => { setApiKey(e.target.value); setClearKey(false); }}/></label>
            {config?.hasKey && <label className="cw-clear-key"><input type="checkbox" checked={clearKey} onChange={e => setClearKey(e.target.checked)}/>清除已保存凭证</label>}
            <p className="cw-helper">凭证仅用当前 Windows 账户加密保存在本机。留空保留原凭证。API Key 自 2027 年起可能受每日调用限制。</p>
            {error && <p className="cw-error">{error}</p>}
            <button className="cw-save" type="submit" disabled={saving}>保存并刷新</button>
          </form>
        </div>
      )}
    </section>
  );
}
