import {rainIsFresh, futureRain, rainAmount, timestamp, timeLabel, weatherCode, type WeatherData} from './model.ts';

/** A nowcast is a forecast near this location, never an observed rain intensity. */
export function currentRain(data: WeatherData|null, now=Date.now()) {
  const code=data?.forecast?.current?.weather_code;
  const original=code==null?'暂无数据':weatherCode(code)[0];
  const scene=code==null?'cloud':weatherCode(code)[1];
  const result={active:false, conflict:false, code:code??3, label:original, source:''};
  const age=now-(data?.forecastFetchedAt??now/1000)*1000;
  if(code==null||data?.forecastError||age < -60000||age>45*60000||
    !rainIsFresh(data,now)||scene==='snow'||scene==='storm')return result;
  const point=futureRain(data!.minutely,now).filter(p=>timestamp(p.fxTime)<=now).pop();
  if(!point||point.type!=='rain'||(rainAmount(point)??0)<=0)return result;
  return {active:true,conflict:scene!=='rain',code:scene==='rain'?code!:399,
    label:scene==='rain'?original:'附近可能有雨',source:`短时预报 · ${timeLabel(data!.minutely!.updateTime)} 更新`};
}

