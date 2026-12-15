import {rainIsFresh, futureRain, rainAmount, timestamp, timeLabel, weatherCode, type WeatherData} from './model.ts';

/**
 * Three independent precipitation signals. They are never merged:
 * - observed: what the local current weather code actually says. Never overridden.
 * - nowcast: short-term local forecast (minutely). Timing only; does not change code/scene.
 * - nearby: optional radar band signal around the place. Does not change code/scene or trigger animation.
 */
export interface ObservedSignal {
  known: boolean;
  code: number | null;
  label: string;
  scene: string;
  /** true only when the local observation itself is rain, storm or snow */
  actual: boolean;
  fresh: boolean;
}

export interface NowcastSignal {
  /** local short-term forecast expects rain within the next hour */
  active: boolean;
  /** forecast start time (epoch ms) */
  from: number;
  /** forecast end time (exclusive, epoch ms) */
  until: number;
  updated: string;
  /** e.g. 预计未来 1 小时有雨 */
  text: string;
}

export interface NearbySignal {
  active: boolean;
  /** expected arrival time (epoch ms) when the radar gives one with confidence */
  eta: number | null;
  /** true only when the arrival time is considered reliable */
  etaCertain: boolean;
  text: string;
}

export interface RainState {
  /** observed weather code (never replaced by nowcast/nearby) */
  code: number;
  /** observed condition label */
  label: string;
  /** observed scene: sun / cloud / cloud-sun / rain / storm / snow / fog / neutral */
  scene: string;
  /** legacy convenience: local observed precipitation only */
  active: boolean;
  conflict: boolean;
  source: string;
  observed: ObservedSignal;
  nowcast: NowcastSignal | null;
  nearby: NearbySignal | null;
}

const emptyObserved = (): ObservedSignal => ({known: false, code: null, label: '暂无数据', scene: 'neutral', actual: false, fresh: false});

/** Observed precipitation only. Forecast or nearby signals never touch code/scene here. */
export function currentRain(data: WeatherData | null, now = Date.now()): RainState {
  const code = data?.forecast?.current?.weather_code;
  const known = code != null && Number.isFinite(code);
  const [label, scene] = known ? weatherCode(code!) : ['暂无数据', 'neutral'];
  const age = now - (data?.forecastFetchedAt ?? now / 1000) * 1000;
  const fresh = known && !data?.forecastError && age >= -60000 && age <= 45 * 60000 && !data?.forecast?.sectionErrors?.current;
  const observed: ObservedSignal = known
    ? {known: true, code: code!, label, scene, actual: scene === 'rain' || scene === 'storm' || scene === 'snow', fresh}
    : emptyObserved();

  // Local nowcast: describe upcoming rain timing, but never rewrite the current condition.
  let nowcast: NowcastSignal | null = null;
  if (fresh && rainIsFresh(data, now)) {
    const points = futureRain(data!.minutely, now).filter(
      (p) => p.type === 'rain' && (rainAmount(p) ?? 0) > 0 && timestamp(p.fxTime) <= now + 60 * 60000,
    );
    if (points.length) {
      const from = Math.max(timestamp(points[0].fxTime), now);
      const until = timestamp(points[points.length - 1].fxTime) + 5 * 60000;
      nowcast = {
        active: true,
        from,
        until,
        updated: data!.minutely!.updateTime,
        text: observed.actual ? `短时预报：预计持续至约 ${timeLabel(until / 1000)}` : '预计未来 1 小时有雨',
      };
    }
  }

  // Nearby radar band signal (optional; absent when the provider gives no data).
  const near = data?.nearbyRain;
  let nearby: NearbySignal | null = null;
  if (near?.active) {
    const eta = near.eta != null && Number.isFinite(near.eta) ? near.eta : null;
    const etaCertain = !!eta && !!near.etaCertain;
    nearby = {
      active: true,
      eta,
      etaCertain,
      text: etaCertain && eta ? `预计 ${timeLabel(eta / 1000)} 前后影响本地` : '附近雷达有雨带，到达时间待观察',
    };
  }

  return {
    code: observed.known ? observed.code! : 3,
    label: observed.label,
    scene: observed.known ? observed.scene : 'neutral',
    active: observed.actual,
    conflict: false,
    source: data?.forecast?.current?.time ? `本地实况 · ${timeLabel(data.forecast.current.time)}` : '',
    observed,
    nowcast,
    nearby,
  };
}
