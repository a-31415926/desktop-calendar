import { activeAlerts } from './extras.ts';
import { precipitationMotion, timestamp, weatherCode, type WeatherData } from './model.ts';
import type { selectedForecast } from './selectedForecast.ts';
import type { Motion } from '../hooks/calender/appearance.ts';

export type Selected = ReturnType<typeof selectedForecast>;
export interface Sky {
  rain: number;
  rainTint: number;
  snow: number;
  cloud: number;
  fog: number;
  sun: number;
  storm: number;
  wind: number;
  squall: number;
  night: number;
  city: number;
  shanghai: number;
  shangqiu: number;
  fallSpeed: number;
}
export const motionLevels = {
  static: { fps: 0, density: 1, speed: 0 },
  gentle: { fps: 18, density: 0.74, speed: 0.72 },
  standard: { fps: 30, density: 1, speed: 1 },
  rich: { fps: 40, density: 1.3, speed: 1.12 },
} satisfies Record<Motion, { fps: number; density: number; speed: number }>;

export function isNight(data: WeatherData | null, selected: Selected, now: number) {
  if (!selected.isToday) return false;
  const current = data?.forecast?.current;
  if (current && current.is_day >= 0) return current.is_day === 0;
  const daily = data?.forecast?.daily;
  const rise = timestamp(daily?.sunrise[selected.index] || ''),
    set = timestamp(daily?.sunset[selected.index] || '');
  if (Number.isFinite(rise) && Number.isFinite(set) && rise < set) return now < rise || now >= set;
  const hour = new Date(now + 8 * 3600000).getUTCHours();
  return hour < 6 || hour >= 18;
}

export function skyFor(data: WeatherData | null, day: Selected, now: number): Sky {
  const code = day.code ?? -1;
  const valid = day.scene !== 'neutral' && weatherCode(code)[0] !== '暂无数据';
  const scene = valid ? day.scene : 'neutral';
  const wet = scene === 'rain' || scene === 'storm';
  const particles = precipitationMotion(code, valid);
  const snow = scene === 'snow' ? particles.count : 0;
  const patchy = [1, 2, 101, 102, 103, 151, 152, 153].includes(code);
  const fog = scene === 'fog' ? 1 : 0;
  const storm = scene === 'storm' ? 1 : 0;
  const typhoon =
    day.isToday &&
    valid &&
    activeAlerts(data?.extras?.alerts, now).some(
      (a) => /台风/.test(a.headline) && !/解除|取消|终止/.test(a.headline),
    );
  const place = data?.location;
  // Stylised Pudong landmarks only for reference points around Shanghai.
  const shanghai =
    !!place &&
    place.latitude >= 30.65 &&
    place.latitude <= 31.9 &&
    place.longitude >= 120.85 &&
    place.longitude <= 122;
  // Stylised Shangqiu old-city gate only around the Shangqiu reference area.
  const shangqiu =
    !!place &&
    place.latitude >= 33.9 &&
    place.latitude <= 34.9 &&
    place.longitude >= 115.1 &&
    place.longitude <= 116.2;
  const speed = day.isToday ? data?.forecast?.current?.wind_speed_10m : day.wind;
  const wind =
    speed != null && Number.isFinite(speed) ? Math.max(0, Math.min(1, speed / 55)) : 0.15;
  return {
    rain: wet ? particles.count : 0,
    rainTint: wet ? Math.min(1, particles.count / 18) : 0,
    snow,
    storm,
    fog,
    cloud: typhoon
      ? 1
      : wet
        ? 0.87 + storm * 0.13
        : snow
          ? 0.65
          : fog
            ? 0.48
            : scene === 'sun'
              ? 0.035
              : valid
                ? patchy
                  ? 0.5
                  : 0.91
                : 0,
    sun: !valid || typhoon ? 0 : scene === 'sun' ? 1 : patchy ? 0.79 : 0,
    night: isNight(data, day, now) && valid ? 1 : 0,
    wind: typhoon ? 1 : wind,
    squall: typhoon ? 1 : 0,
    city: valid ? 1 : 0,
    shanghai: shanghai ? 1 : 0,
    shangqiu: shangqiu && !shanghai ? 1 : 0,
    fallSpeed: particles.count ? 1 / particles.seconds : 1,
  };
}

export function blendSky(a: Sky, b: Sky, progress: number): Sky {
  const u = Math.min(1, Math.max(0, progress)),
    k = u * u * (3 - 2 * u);
  if (u === 1) return b;
  const state = { ...a };
  for (const key of Object.keys(a) as (keyof Sky)[]) state[key] = a[key] + (b[key] - a[key]) * k;
  return state;
}

// Keep gaps in the forecast visible. Coordinates are relative to a single hour.
export function temperaturePoints(hours: Selected['hours']) {
  const temps = hours
    .map((h) => h.temp)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const min = Math.min(...temps),
    max = Math.max(...temps);
  const y = hours.map((h) =>
    h.temp == null || !Number.isFinite(h.temp)
      ? null
      : 11 - ((h.temp - (min + max) / 2) * 14) / Math.max(max - min, 3),
  );
  const joined = (i: number, j: number) =>
    y[i] != null &&
    y[j] != null &&
    Math.abs(timestamp(hours[j].time) - timestamp(hours[i].time)) === 3600000;
  return y.map((p, i) =>
    p == null
      ? null
      : {
          y: p,
          before: joined(i, i - 1) ? (p + y[i - 1]!) / 2 : null,
          after: joined(i, i + 1) ? (p + y[i + 1]!) / 2 : null,
        },
  );
}
