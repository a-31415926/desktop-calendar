import test from 'node:test';
import assert from 'node:assert/strict';
import { currentRain } from '../src/weather/currentRain.ts';
import { rainSummary, severeRain } from '../src/weather/rainSummary.ts';
import { skyFor } from '../src/weather/sky.ts';
import { selectedForecast } from '../src/weather/selectedForecast.ts';

const now = Date.parse('2026-12-15T10:40:00+08:00');
const today = '2026-12-15';

function payload({ code = 104, minutely = null, nearbyRain = null, isDay = 1, minutelyFetchedAt = now / 1000 } = {}) {
  return {
    location: { latitude: 34.446, longitude: 115.635 },
    forecastFetchedAt: now / 1000,
    forecastError: null,
    minutelyFetchedAt,
    minutely,
    nearbyRain,
    forecast: {
      current: { weather_code: code, is_day: isDay },
      daily: {
        time: [today, '2026-12-16'],
        weather_code: [code, 100],
        sunrise: ['2026-12-15T06:50+08:00'],
        sunset: ['2026-12-15T16:58+08:00'],
        temperature_2m_max: [10, 11],
        temperature_2m_min: [4, 3],
        precipitation_probability_max: [20, 10],
      },
      hourly: { time: [] },
    },
  };
}
const rainyMinutely = {
  updateTime: new Date(now - 60000).toISOString(),
  summary: '未来两小时有雨',
  minutely: [
    { fxTime: new Date(now - 60000).toISOString(), precip: '0.1', type: 'rain' },
    { fxTime: new Date(now + 20 * 60000).toISOString(), precip: '0.6', type: 'rain' },
    { fxTime: new Date(now + 35 * 60000).toISOString(), precip: '0.3', type: 'rain' },
  ],
};

test('rain summary follows observed > short-term forecast > nearby > dry and never merges them', () => {
  // 1. Observed rain wins; the short-term forecast only adds timing.
  const observed = rainSummary(currentRain(payload({ code: 305, minutely: rainyMinutely }), now), { isToday: true, observedAvailable: true, nowcastAvailable: true, dryTitle: '预计无降水' });
  assert.equal(observed.tone, 'observed');
  assert.equal(observed.title, '本地实况 · 当前小雨');
  assert.match(observed.note, /短时预报：预计持续至约 11:20/);

  // 2. Overcast at the moment, rain in the short-term forecast: the condition stays 阴.
  const nowcast = rainSummary(currentRain(payload({ code: 104, minutely: rainyMinutely }), now), { isToday: true, observedAvailable: true, nowcastAvailable: true });
  assert.equal(nowcast.tone, 'forecast');
  assert.match(nowcast.title, /^本地预报 · 预计未来 1 小时有雨/);
  assert.match(nowcast.note, /实况为阴 · 10:40–11:20/);
  const nowcastState = currentRain(payload({ code: 104, minutely: rainyMinutely }), now);
  assert.equal(nowcastState.label, '阴');
  assert.equal(nowcastState.scene, 'cloud');
  assert.equal(nowcastState.active, false);

  // 3. Nearby band without a reliable ETA: neutral wording, no claimed local rain.
  const near = rainSummary(currentRain(payload({ nearbyRain: { active: true } }), now), { isToday: true, observedAvailable: true, nowcastAvailable: true });
  assert.equal(near.tone, 'near');
  assert.equal(near.title, '附近雷达有雨带');
  assert.equal(near.note, '当前位置暂未监测到降雨；是否移来及到达时间仍需观察');

  // 4. Reliable ETA upgrades to amber and shows the time; an uncertain ETA does not.
  const eta = rainSummary(currentRain(payload({ nearbyRain: { active: true, eta: now + 40 * 60000, etaCertain: true } }), now), { isToday: true, observedAvailable: true, nowcastAvailable: true });
  assert.equal(eta.tone, 'near-amber');
  assert.match(eta.note, /^预计 11:20 前后影响本地；当前实况仍为阴/);
  const uncertain = rainSummary(currentRain(payload({ nearbyRain: { active: true, eta: now + 40 * 60000, etaCertain: false } }), now), { isToday: true, observedAvailable: true, nowcastAvailable: true });
  assert.equal(uncertain.tone, 'near');
  assert.doesNotMatch(uncertain.note, /11:20/);

  assert.equal(rainSummary(currentRain(payload({ code: 100 }), now), {isToday:true, observedAvailable:true, nowcastAvailable:true,dryTitle:undefined}),null);
  // 5. Dry: falls through to the panel's own conclusion.
  const dry = rainSummary(currentRain(payload({ code: 100 }), now), { isToday: true, observedAvailable: true, nowcastAvailable: true, dryTitle: '预计无降水', dryNote: '未来 2 小时' });
  assert.deepEqual(dry, { tone: 'dry', title: '预计无降水', note: '未来 2 小时' });
});

test('Open-Meteo without a QWeather key still shows observed rain and hides short-term forecast text', () => {
  const rain = currentRain(payload({ code: 305, minutely: rainyMinutely }), now);
  // Observed rain is provider-independent: it stays visible without QWeather credentials.
  const openMeteo = rainSummary(rain, { isToday: true, observedAvailable: true, nowcastAvailable: false });
  assert.equal(openMeteo.tone, 'observed');
  assert.equal(openMeteo.title, '本地实况 · 当前小雨');
  assert.equal(openMeteo.note, '');

  // Short-term forecast wording only appears when QWeather minutely is available.
  const overcast = currentRain(payload({ code: 104, minutely: rainyMinutely }), now);
  assert.equal(rainSummary(overcast, { isToday: true, observedAvailable: true, nowcastAvailable: false }), null);
  assert.equal(rainSummary(overcast, { isToday: true, observedAvailable: true, nowcastAvailable: true }).tone, 'forecast');

  // No local observation → nothing to claim. Future dates and missing data stay silent.
  assert.equal(rainSummary(rain, { isToday: true, observedAvailable: false, nowcastAvailable: false }), null);
  assert.equal(rainSummary(rain, { isToday: false, observedAvailable: true, nowcastAvailable: true }), null);
  assert.equal(rainSummary(null, { isToday: true, observedAvailable: true, nowcastAvailable: true }), null);
});

test('only heavy or stormy observed rain requests amber emphasis; light rain stays blue', () => {
  assert.equal(severeRain(currentRain(payload({ code: 305 }), now)), false);
  assert.equal(severeRain(currentRain(payload({ code: 306 }), now)), false);
  assert.equal(severeRain(currentRain(payload({ code: 307 }), now)), true);
  assert.equal(severeRain(currentRain(payload({ code: 302 }), now)), true);
  assert.equal(severeRain(currentRain(payload({ code: 104 }), now)), false);
  assert.equal(severeRain(null), false);
});

test('rain and snow animation only ever comes from the local observation', () => {
  const nowcastOnly = payload({ code: 104, minutely: rainyMinutely });
  const skyNowcast = skyFor(nowcastOnly, selectedForecast(nowcastOnly, today, now), now);
  assert.equal(skyNowcast.rain, 0);
  assert.equal(skyNowcast.snow, 0);
  assert.equal(skyNowcast.city, 1);

  const nearbyOnly = payload({ code: 104, nearbyRain: { active: true, eta: now + 40 * 60000, etaCertain: true } });
  const skyNearby = skyFor(nearbyOnly, selectedForecast(nearbyOnly, today, now), now);
  assert.equal(skyNearby.rain, 0);
  assert.equal(skyNearby.snow, 0);

  const observed = payload({ code: 305 });
  assert.ok(skyFor(observed, selectedForecast(observed, today, now), now).rain > 0);
  const snow = payload({ code: 400 });
  assert.ok(skyFor(snow, selectedForecast(snow, today, now), now).snow > 0);
});

test('sky picks exactly one silhouette family: Shanghai, Shangqiu or the generic town', () => {
  const place = (latitude, longitude) => {
    const d = payload({ code: 100 });
    d.location = { latitude, longitude };
    return skyFor(d, selectedForecast(d, today, now), now);
  };
  const jingan = place(31.29, 121.45);
  const baoshan = place(31.37, 121.43);
  assert.equal(jingan.shanghai, 1);
  assert.equal(baoshan.shanghai, 1);
  assert.equal(jingan.shangqiu, 0);
  const shangqiu = place(34.446, 115.635);
  assert.equal(shangqiu.shangqiu, 1);
  assert.equal(shangqiu.shanghai, 0);
  for (const [lat, lng] of [[39.9, 116.4], [34.75, 113.6], [30.2, 120.2]]) {
    const other = place(lat, lng);
    assert.equal(other.shanghai, 0, `${lat},${lng}`);
    assert.equal(other.shangqiu, 0, `${lat},${lng}`);
    assert.equal(other.city, 1, `${lat},${lng}`);
  }
});

test('incomplete dry samples stay silent but never suppress observed precipitation',()=>{
  const options={isToday:true, observedAvailable:true, nowcastAvailable:true};
  assert.equal(rainSummary(currentRain(payload({code:104}),now),options),null);
  assert.equal(rainSummary(currentRain(payload({code:305}),now),options).tone,'observed');
});
