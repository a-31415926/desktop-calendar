import {fitWeatherPanel} from './weatherFit.ts';
import { Dropdown } from 'antd';
import {useCalendarViewContext} from '../../../hooks/calender/CalendarViewContext.tsx';
import {useCalendarAppearance} from '../../../hooks/calender/useCalendarAppearance.ts';
import { ReloadOutlined, CloseOutlined } from '@ant-design/icons';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Dayjs } from 'dayjs';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import {
  ageLabel, number, timeLabel, weatherCode, dateKey, timestamp, probabilityLabel,
  rainIsFresh,
  type Settings, type SettingsResponse, type WeatherData,
} from '../../../weather/model.ts';
import { localAir, extraIsFresh, chineseAirBand } from '../../../weather/extras.ts';
import {weatherAttention,weatherDataIssues} from '../../../weather/calendarWeather.ts';
import {selectedForecast} from '../../../weather/selectedForecast.ts';
import DateFocus from './DateFocus.tsx';
import {panelDetails} from '../../../weather/panelDetails.ts';
import {dayWeatherFacts,uvIndexLabel} from '../../../weather/dayWeatherFacts.ts';
import {temperaturePoints} from '../../../weather/sky.ts';
import {windFacts} from '../../../weather/windFacts.ts';
import {weatherFailure} from '../../../weather/weatherErrors.ts';
import {rainSummary, severeRain} from '../../../weather/rainSummary.ts';
import {placeDisplay, placeOptionLabel} from '../../../weather/placeDisplay.ts';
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

/** 地点定位图标（与顶部置顶按钮的图钉不同形）。 */
function PlacePin() {
  return (
    <svg className="cw-place-pin" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 18s5.6-5.2 5.6-9.4A5.6 5.6 0 0 0 4.4 8.6C4.4 12.8 10 18 10 18Z" />
      <circle cx="10" cy="8.6" r="2" />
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
  const {headerProps:{theme}}=useCalendarViewContext();
  const {motion,text,size}=useCalendarAppearance();
  const panel = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement | null>(null);
  const forecastStrip=useRef<HTMLDivElement|null>(null);
  const [hourStart,setHourStart]=useState(0);
  const selectedKey=selectedDate.format('YYYY-MM-DD');
  useLayoutEffect(()=>{forecastStrip.current?.scrollTo({left:0,behavior:'instant'});setHourStart(0);},[selectedKey]);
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
  const retry = () => { if (config) void retrieve(config.settings, true); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft) void save(draft, clearKey ? '' : apiKey.trim() || undefined);
  };

  const view = selected;
  const viewKey = selectedKey;
  const showDateCard = !selected.isToday && !selected.available;
  const {hours,rainNow}=view;
  const curve=temperaturePoints(hours);
  const daily=data?.forecast?.daily;
  const dayRain=daily?.probability_day?.[view.index],nightRain=daily?.probability_night?.[view.index];
  const split=!view.isToday&&view.available&&(dayRain!=null||nightRain!=null);
  const inCurrentHour=(time:string)=>view.isToday&&timestamp(time)<=clock&&timestamp(time)>clock-3600000;
  const heading=hourStart>0&&hours[hourStart]
    ? dateKey(timestamp(hours[hourStart].time)).slice(5).replace('-','/')+' '+timeLabel(hours[hourStart].time)+' 起'
    : !view.isToday ? '当日逐小时'
    : hours.length>=6&&!inCurrentHour(hours[0].time)?'未来六小时':'逐小时预报';
  const details=panelDetails(data,viewKey,clock);
  const facts=dayWeatherFacts(data,viewKey,clock);
  const wind=windFacts(facts?.wind,facts?.today?data?.forecast?.current?.wind_scale:null,facts?.today?data?.forecast?.current?.wind_direction:null);
  const stale = !!data?.forecast && (!!data.forecastError || clock - data.forecastFetchedAt * 1000 > 45 * 60000);
  const provider = data?.provider ?? config?.settings.provider ?? 'qweather';
  const source = provider === 'qweather' ? '和风天气' : 'Open-Meteo · CC BY 4.0';
  const attention=view.isToday?weatherAttention(data,clock):null;
  const showAttention=attention && !(attention.kind==='attention'&&attention.title==='未来两小时预计有降雨');
  const rawIssues=weatherDataIssues(data,clock,view.isToday);
  const timestamps=data?.forecast?.fetchedAt;
  const updated=timestamps ? [
    timestamps.current && '实况 '+timeLabel(timestamps.current),
    timestamps.hourly && '逐小时 '+timeLabel(timestamps.hourly),
    timestamps.daily && '每日 '+timeLabel(timestamps.daily),
  ].filter(Boolean).join(' · ') : '';
  const issue = error || data?.forecastError || data?.saveError;
  /** 异常两种：有缓存灰显继续展示；无缓存折叠空壳，只给原因与操作。 */
  const failure = weatherFailure(data, error, clock);
  const needsSetup = data?.provider === 'qweather' && !data.qweatherConfigured;
  const collapsed = failure.mode === 'empty' || (needsSetup && !data?.forecast);
  const failureInfo = needsSetup && !data?.forecast
    ? {kind:'needs-setup', title:'尚未连接和风天气', hint:'请在天气设置中填写和风 API Host 与 Key，保存后会自动刷新。'}
    : failure.info ?? {kind:'unknown', title:'天气获取失败', hint:'请重试，或到天气设置检查服务配置。'};
  // 有缓存失败时由顶部失败条统一说明，避免和下方状态行重复报同一件事。
  const dataIssues = failure.mode==='cached' ? rawIssues.filter(item=>!/^天气(获取失败|数据已过期|数据暂缺)/.test(item)) : rawIssues;
  const place = config?.settings.locations[config.settings.selected] ?? data?.location;
  const placeRole = placeDisplay(place).role;
  const air = localAir(data?.extras?.air);
  const airFresh = extraIsFresh(data?.extras?.air, clock, 60 * 60000);
  const band = chineseAirBand(air);
  const showAir = view.isToday && !!data?.qweatherConfigured && provider === 'qweather';
  /**
   * 唯一关键降水结论：本地实况 / 本地短时预报 / 周边雷达三路信号互不覆盖。
   * 实况任何服务商都能给出（Open-Meteo 无和风 Key 时也展示小雨实况）；
   * 短时预报文字只在和风已配置且分钟级数据新鲜时出现。
   */
  const observedAvailable = !!data?.forecast?.current;
  const nowcastAvailable = provider === 'qweather' && !!data?.qweatherConfigured && rainIsFresh(data, clock);
  const rainBlock = rainSummary(rainNow, {
    isToday: view.isToday,
    observedAvailable,
    nowcastAvailable,
    dryTitle: details.rainConclusive ? details.rain : undefined,
    dryNote: details.rainNote,
  });
  /** 琥珀强调只留给强降水（雷暴/大雨以上）或官方预警；普通实况小雨走冷雨蓝。 */
  const rainAmber = rainBlock?.tone === 'observed' && (severeRain(rainNow) || attention?.kind === 'official');

  useLayoutEffect(()=>{
    const el=panel.current;
    if(!el)return;
    const fit=()=>fitWeatherPanel(el);
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(el);
    document.fonts.addEventListener('loadingdone',fit);
    return ()=>{
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone',fit);
    };
  },[selectedKey,showDateCard,data,text,size,hourStart,issue,clock,collapsed,busy]);

  const placePicker = (
    <div className="cw-actions">
      <Dropdown
        classNames={{root:'calendar-appearance-menu place-menu ap-'+theme+' motion-'+motion}}
        trigger={['click']} placement={showDateCard?'topLeft':'bottomLeft'} autoFocus
        disabled={!config||saving}
        menu={{
          selectable:true,
          selectedKeys:[String(config?.settings.selected??0)],
          items:config?.settings.locations.map((item,index)=>({
            key:String(index),
            label:<span className="place-menu-row">
              {item.role && <span>{item.role}</span>}
              <b>{placeOptionLabel(item)}</b>
              {config.settings.selected===index && <span aria-hidden="true">✓</span>}
            </span>,
          }))??[],
          onClick:({key})=>{
            const index=Number(key);
            if(config && config.settings.selected!==index && config.settings.locations[index])
              void save({...config.settings,selected:index});
          },
        }}
      >
        <button type="button" className="cw-place-picker" aria-label={'天气地点，'+placeDisplay(place).full}
          aria-haspopup="menu" disabled={!config||saving}>
          <PlacePin/>{placeRole && <span className="cw-role-tag">{placeRole}</span>}
          <span className="cw-place-name">{placeOptionLabel(place)}</span>
          <svg className="cw-place-caret" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>
        </button>
      </Dropdown>
    </div>
  );
  return (
    <section className="calendar-weather cw-unified" ref={root} data-weather-card data-weather-panel aria-label="常驻地点与出行天气">
      {showDateCard ? (
        <DateFocus date={selectedDate} clock={clock} data={data} actions={placePicker}
          busy={busy} failed={!!issue || !!data?.forecast?.sectionErrors?.current} stale={stale} air={airFresh ? air?.aqi : undefined}
          source={source} retry={retry} disabled={busy||saving||!config}/>
      ) : <>
      <CalendarWeatherHero selected={view} loading={busy&&!data} selectedDate={selectedDate} data={data} error={issue || ''} stale={stale} failureTitle={failure.mode==='empty'?failureInfo.title:undefined} actions={placePicker}/>
      <div ref={panel} className="cw-glance" data-failure={failure.mode==='cached'?'cached':undefined} data-daily-only={!view.isToday&&view.available&&!hours.length||undefined}>
        {failure.mode==='cached' && (
          <div className="cw-failure-bar" role="status">
            <span className="cw-failure-bar-text">更新失败，当前显示 {timeLabel(failure.at ?? 0)} 的数据</span>
            <span className="cw-failure-bar-actions">
              <button type="button" onClick={retry} disabled={busy||saving||!config}>{busy?'重试中…':'重试'}</button>
              <button type="button" onClick={openSettings} disabled={!config}>天气设置</button>
            </span>
          </div>
        )}
        {collapsed ? (
          <div className="cw-failure-card" role="alert" data-kind={failureInfo.kind}>
            <strong>{failureInfo.title}</strong>
            <p>{failureInfo.hint}</p>
            <div className="cw-failure-actions">
              <button type="button" className="cw-btn-primary" onClick={retry} disabled={busy||saving||!config}>{busy?'正在重试…':'重试'}</button>
              <button type="button" onClick={openSettings} disabled={!config}>天气设置</button>
            </div>
          </div>
        ) : (
          <>
            {split&&<div className="cw-periods" aria-label="昼夜降水概率">
              <div><span>白天降水概率</span><b>{probabilityLabel(dayRain)}</b></div>
              <div><span>夜间降水概率</span><b>{probabilityLabel(nightRain)}</b></div>
            </div>}
            {attention && showAttention && (
              <div className={'cw-glance-alert cw-glance-alert-'+attention.kind} title={attention.title+' · '+attention.detail} role="status">
                <span className="cw-glance-alert-mark">{attention.kind==='official'?'⚠':'●'}</span>
                <span>{attention.kind==='official'?'官方预警 · ':!view.isToday?'今日提醒 · ':''}{attention.title}</span>
              </div>
            )}
            {!view.isPast && dataIssues.length>0 && (view.available||hours.length>0) && (
              <div className="cw-glance-status" role="status">{dataIssues.join(' · ')}</div>
            )}
            {view.isToday&&rainBlock&&<div className="cw-rain-block" data-rain-tone={rainBlock.tone} data-rain-wet={rainAmber||undefined}><p className="cw-rain-summary">{rainBlock.title}</p>{rainBlock.note&&<p className="cw-rain-note">{rainBlock.note}</p>}</div>}
            {(showAir || facts || wind.level!=null) && (
              <div className="cw-metrics" aria-label="空气质量、风况与紫外线">
                {showAir && (
                  <span className={'cw-metric cw-glance-air'+(!airFresh?' is-stale':'')} data-aqi-risk={band.risk} title={[air?.primaryPollutant?.name,details.pollutants].filter(Boolean).join(' · ') || '空气质量'}>
                    {air ? `AQI ${number(air.aqi)} ${band.label}` : 'AQI 暂缺'}{air && !airFresh ? ' · 旧' : ''}
                  </span>
                )}
                {showAir && facts && wind.level!=null && <i className="cw-metric-sep" aria-hidden="true"/>}
                {facts && (facts.today || wind.level!=null) && (
                  <span className="cw-metric cw-fact-wind" data-wind-risk={wind.risk}>
                    {wind.level==null ? '风况暂缺' : (facts.today ? (wind.direction??'风力') : '最大风力')+' '+wind.level+' 级'}
                  </span>
                )}
                {facts && (facts.today || wind.level!=null) && (facts.today || facts.uv!=null) && <i className="cw-metric-sep" aria-hidden="true"/>}
                {facts && (facts.today || facts.uv!=null) && (
                  <span className="cw-metric cw-fact-uv" data-uv-risk={facts.uvProtection.risk}>
                    {facts.uv!=null?`UV ${uvIndexLabel(facts.uv)} ${facts.uvProtection.strength}`:(facts.uvStale?'UV 旧数据':'UV 暂缺')}
                  </span>
                )}
                {wind.level!=null && (
                  <div className="cw-wind-guide" data-wind-risk={wind.risk}>
                    <span><svg aria-hidden="true" viewBox="0 0 20 18"><path d="M2 6h9a2.5 2.5 0 1 0-2.5-2.5M1 9h15a2.5 2.5 0 1 0-2.5-2.5M3 12h8a2.5 2.5 0 1 1-2.5 2.5"/></svg>{wind.observation}</span>
                    {wind.speed!=null && <b>{number(wind.speed,' km/h')}</b>}
                    <span>{wind.advice}</span>
                  </div>
                )}
                {facts?.uv!=null && <div className="cw-uv-guide">
                  <span>{facts.showUvMax?'今日最高 UV '+uvIndexLabel(facts.uvMax):'紫外线'}</span>
                  <span>{facts.showUvMax?'当前 · ':''}{facts.uvProtection.guidance}</span>
                </div>}
              </div>
            )}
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
                    {h.probability!=null && <small className={h.probability > 0 ? undefined : 'cw-prob-zero'} title="降水概率" aria-label={"降水概率 "+probabilityLabel(h.probability)}>{probabilityLabel(h.probability)}</small>}
                  </div>
                ))}
              </div>
            </div>:view.available&&!data?.forecast?.sectionErrors?.hourly&&<p className="cw-glance-empty">{view.empty}</p>}
            {!view.isToday&&view.available&&!hours.length&&view.high!=null&&view.low!=null&&
              <div className="cw-range"><span>昼夜温差</span><strong>{number(view.high-view.low,'°')}</strong></div>}
            {details.sun&&<div className="cw-sun-times"><span>日出 <strong>{details.sun.rise}</strong></span><span>日落 <strong>{details.sun.set}</strong></span></div>}
          </>
        )}
        <div className="cw-glance-bottom">
          <span title={updated?'获取时间 · '+updated:undefined}>{source} · {ageLabel(data?.forecastFetchedAt ?? 0,clock)}</span>
          <button type="button" onClick={retry} disabled={busy||saving||!config} aria-label="刷新天气" title="刷新天气"><ReloadOutlined/></button>
        </div>
      </div>
      </>}
      {editing && draft && (
        <div className="cw-settings-overlay" role="dialog" aria-label="天气设置">
          <form className="cw-settings" onSubmit={submit}>
            <div className="cw-settings-heading">
              <strong>天气设置</strong>
              <button type="button" onClick={() => setEditing(false)} aria-label="关闭设置"><CloseOutlined /></button>
            </div>
            <p className="cw-helper">地点为参考坐标，可以按需修改。角色标签仅用于区分地点（如宿舍、公司、老家），留空则不显示。</p>
            {draft.locations.map((l, i) => (
              <div className="cw-place-editor" key={i}>
                <label>地点<input required maxLength={16} value={l.name} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, name: e.target.value } : v) })}/></label>
                <label>角色（可选）<input maxLength={8} placeholder="如 宿舍 / 公司" value={l.role ?? ''} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, role: e.target.value } : v) })}/></label>
                <label>经度<input required type="number" step="any" min="-180" max="180" value={l.longitude} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, longitude: e.target.valueAsNumber } : v) })}/></label>
                <label>纬度<input required type="number" step="any" min="-90" max="90" value={l.latitude} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v, n) => n === i ? { ...v, latitude: e.target.valueAsNumber } : v) })}/></label>
                <label>说明<input maxLength={80} value={l.description} onChange={e => setDraft({ ...draft, locations: draft.locations.map((v,n) => n === i ? { ...v, description: e.target.value } : v) })}/></label>
              </div>
            ))}
            {draft.locations.length < 5 && <button type="button" className="cw-add-place" onClick={() => setDraft({ ...draft, locations: [...draft.locations, { name: '其他地点', role: '', description: '可自行修改坐标', latitude: 31.23, longitude: 121.47 }] })}>＋ 添加地点</button>}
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
