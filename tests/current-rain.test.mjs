import test from 'node:test';
import assert from 'node:assert/strict';
import {currentRain} from '../src/weather/currentRain.ts';
import {selectedForecast} from '../src/weather/selectedForecast.ts';

const now = Date.parse('2026-10-29T17:37:00+08:00');
const make = () => ({
  forecast: { current: { weather_code: 104 } },
  forecastFetchedAt: now / 1000,
  forecastError: null,
  minutelyFetchedAt: now / 1000,
  minutely: {
    updateTime: '2026-10-29T17:30:00+08:00',
    minutely: [{fxTime: '2026-10-29T17:35:00+08:00', precip: '0.15', type: 'rain'}],
  },
});

test('a local short-term forecast never rewrites the current observation', () => {
  const r = currentRain(make(), now);
  assert.equal(r.observed.code, 104);
  assert.equal(r.code, 104, 'observed code must stay 104 (阴)');
  assert.equal(r.label, '阴');
  assert.equal(r.scene, 'cloud');
  assert.equal(r.active, false, 'nowcast rain must not be treated as observed rain');
  assert.equal(r.observed.actual, false);
  assert.equal(r.nowcast.active, true);
  assert.match(r.nowcast.text, /预计未来 1 小时有雨/);
});

test('observed precipitation is reported from the current weather code only', () => {
  const d = make();
  d.forecast.current.weather_code = 305;
  const r = currentRain(d, now);
  assert.equal(r.observed.actual, true);
  assert.equal(r.active, true);
  assert.equal(r.code, 305);
  assert.equal(r.scene, 'rain');
  assert.equal(r.label, '小雨');
});

test('forecast beyond one hour, a dry point, invalid amounts or snow do not become local nowcast', () => {
  for (const p of [
    {fxTime: '2026-10-29T18:50:00+08:00', precip: '1', type: 'rain'},
    {fxTime: '2026-10-29T17:35:00+08:00', precip: '0', type: 'rain'},
    {fxTime: '2026-10-29T17:35:00+08:00', precip: '', type: 'rain'},
    {fxTime: '2026-10-29T17:35:00+08:00', precip: '1', type: 'snow'},
  ]) {
    const d = make();
    d.minutely.minutely = [p];
    assert.equal(currentRain(d, now).nowcast, null);
  }
});

test('stale, failed and future-dated responses never drive live rain or nowcast', () => {
  for (const change of [
    (d) => (d.rainError = 'offline'),
    (d) => (d.minutelyFetchedAt -= 1200),
    (d) => (d.minutely.updateTime = '2026-10-29T16:00:00+08:00'),
    (d) => (d.minutelyFetchedAt += 600),
    (d) => (d.forecastError = 'offline'),
  ]) {
    const d = make();
    change(d);
    const r = currentRain(d, now);
    assert.equal(r.nowcast, null);
    assert.equal(r.active, false);
  }
});

test('partial endpoint success never invents a current reading', () => {
  const d = make();
  d.forecast = null;
  const r = currentRain(d, now);
  assert.equal(r.active, false);
  assert.equal(r.observed.known, false);
  const e = make();
  e.minutely.minutely[0].precip = null;
  assert.equal(currentRain(e, now).nowcast, null);
});

test('nearby radar rain is a separate signal: it changes neither code, scene nor animation input', () => {
  const d = make();
  d.minutely.minutely = [];
  d.nearbyRain = {active: true, eta: null, etaCertain: false};
  const r = currentRain(d, now);
  assert.equal(r.nearby.active, true);
  assert.equal(r.nearby.etaCertain, false);
  assert.match(r.nearby.text, /附近雷达有雨带/);
  assert.equal(r.code, 104);
  assert.equal(r.scene, 'cloud');
  assert.equal(r.active, false);

  const eta = Date.parse('2026-10-29T18:05:00+08:00');
  const d2 = make();
  d2.minutely.minutely = [];
  d2.nearbyRain = {active: true, eta, etaCertain: true};
  const r2 = currentRain(d2, now);
  assert.equal(r2.nearby.etaCertain, true);
  assert.match(r2.nearby.text, /18:05/);
  assert.equal(r2.scene, 'cloud');
});

test('selected date scene follows observed today / daily forecast and never borrows nowcast', () => {
  const d = make();
  d.forecast.daily = {
    time: ['2026-10-29', '2026-10-30'],
    weather_code: [104, 305],
    temperature_2m_max: [20, 18],
    temperature_2m_min: [10, 9],
    precipitation_probability_max: [10, 80],
  };
  d.forecast.hourly = {
    time: ['2026-10-29T17:00+08:00', '2026-10-29T18:00+08:00'],
    weather_code: [104, 104],
    temperature_2m: [15, 14],
    precipitation_probability: [10, 10],
    precipitation: [0, 0],
  };
  const today = selectedForecast(d, '2026-10-29', now);
  assert.equal(today.scene, 'cloud');
  assert.equal(today.code, 104);
  assert.equal(today.rainNow.nowcast.active, true);

  const tomorrow = selectedForecast(d, '2026-10-30', now);
  assert.equal(tomorrow.scene, 'rain');
  assert.equal(tomorrow.rainNow, null);
});
