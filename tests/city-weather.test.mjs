import test from 'node:test';
import assert from 'node:assert/strict';
import { blendSky, motionLevels, skyFor, temperaturePoints } from '../src/weather/sky.ts';
import { selectedForecast } from '../src/weather/selectedForecast.ts';
import { normalizeView, resolveTheme, sizePercent } from '../src/hooks/calender/appearance.ts';
import { wholeCalendarScale } from '../src/hooks/calender/calendarBounds.ts';

const now = Date.parse('2027-02-06T19:32+08:00');
const data = {
  forecastFetchedAt: now / 1000,
  location: { latitude: 31.25, longitude: 121.45 },
  forecast: {
    current: { weather_code: 305, is_day: -1 },
    daily: {
      time: ['2027-02-06', '2027-02-07'],
      weather_code: [305, 100],
      sunrise: ['2027-02-06T06:00+08:00'],
      sunset: ['2027-02-06T17:35+08:00'],
      temperature_2m_max: [21, 22],
      temperature_2m_min: [14, 13],
      precipitation_probability_max: [55, 0],
    },
    hourly: { time: [] },
  },
};
function state(code, edit = () => {}, day = '2027-02-06') {
  const d = structuredClone(data);
  d.forecast.current.weather_code = code;
  edit(d);
  return skyFor(d, selectedForecast(d, day, now), now);
}

test('real weather drives the animated scene and night never adds a moon to thunderstorms', () => {
  const light = state(305),
    medium = state(306),
    heavy = state(307),
    storm = state(302);
  assert.ok(light.rain >= 36 && light.rain < medium.rain && medium.rain < heavy.rain);
  assert.ok(heavy.fallSpeed > medium.fallSpeed && medium.fallSpeed > light.fallSpeed);
  assert.equal(storm.night, 1);
  assert.equal(storm.storm, 1);
  assert.equal(storm.sun, 0);
  assert.equal(state(100).sun, 1);
  assert.equal(state(100, (d) => (d.forecast.current.is_day = 1)).night, 0);
  assert.equal(state(104).sun, 0);
  assert.ok(state(101).sun > 0);
  assert.ok(state(501).fog > 0);
  assert.ok(state(402).snow > state(400).snow);
  assert.equal(light.shanghai, 1);
  assert.equal(state(305, (d) => (d.location.latitude = 34.5)).shanghai, 0);
  assert.equal(state(305, (d) => (d.forecastError = 'offline')).city, 0);
  assert.equal(state(305, () => {}, '2027-02-10').city, 0);
});

test('typhoon scene requires a live alert and cannot leak to a different day', () => {
  const alert = (d) => {
    d.extras = {
      alerts: { fetchedAt: now / 1000, value: { alerts: [{ headline: '台风黄色预警' }] } },
    };
  };
  assert.equal(state(307, alert).squall, 1);
  assert.equal(
    state(307, (d) => {
      alert(d);
      d.extras.alerts.fetchedAt -= 1201;
    }).squall,
    0,
  );
  assert.equal(
    state(307, (d) => {
      alert(d);
      d.extras.alerts.value.alerts[0].headline = '解除台风黄色预警';
    }).squall,
    0,
  );
  assert.equal(state(307, (d) => (d.forecast.current.wind_speed_10m = 100)).squall, 0);
  const next = state(307, alert, '2027-02-07');
  assert.equal(next.sun, 1);
  assert.equal(next.squall, 0);
  assert.equal(next.night, 0);
});

test('an interrupted transition carries forward the visible state, even when rain gets heavier', () => {
  const a = state(305),
    b = state(307),
    c = state(100);
  const mid = blendSky(a, b, 0.5);
  assert.ok(mid.rain > a.rain && mid.rain < b.rain);
  assert.deepEqual(blendSky(mid, c, 0), mid);
  assert.deepEqual(blendSky(mid, c, 1), c);
  assert.equal(motionLevels.static.fps, 0);
  assert.ok(
    motionLevels.gentle.density < motionLevels.standard.density &&
      motionLevels.rich.density > motionLevels.standard.density,
  );
});

test('temperature trend breaks on missing values and skipped hours', () => {
  const pts = temperaturePoints(
    [12, 10, null, 15, 16].map((temp, i) => ({
      temp,
      time: new Date(now + [0, 1, 2, 3, 5][i] * 3600000).toISOString(),
    })),
  );
  assert.equal(pts[0].after, pts[1].before);
  assert.ok(pts[0].y < pts[1].y);
  assert.equal(pts[1].after, null);
  assert.equal(pts[2], null);
  assert.equal(pts[3].before, null);
  assert.equal(pts[3].after, null);
});

test('per-device zoom, text size and automatic appearance have independent bounds', () => {
  for (const [size, pct] of [
    ['compact', 82],
    ['standard', 91],
    ['large', 100],
    [84, 84],
    [2, 75],
    [200, 110],
  ]) {
    assert.equal(sizePercent(normalizeView({ size }).size), pct);
  }
  assert.equal(normalizeView({ size: 77, text: 200 }).text, 110);
  for (let i = 75; i <= 110; i++)
    assert.equal(wholeCalendarScale(i, { width: 1600, height: 900 }), i / 100);
  assert.ok(wholeCalendarScale(110, { width: 790, height: 612 }) * 776 <= 790.001);
  assert.deepEqual(
    [5, 6, 17, 18].map((h) => resolveTheme('auto', h)),
    ['dark', 'light', 'light', 'dark'],
  );
  assert.equal(resolveTheme('light', 21), 'light');
  assert.equal(resolveTheme('dark', 12), 'dark');
});

test('rain tint follows the scene blend independently of the number of particles', () => {
  const clear=state(100);
  const drizzle=state(305);
  const downpour=state(307);
  assert.equal(clear.rainTint,0);
  for (const wet of [drizzle,downpour]) {
    assert.equal(wet.rainTint,1);
    assert.equal(blendSky(clear,wet,.5).rainTint,.5);
    assert.equal(blendSky(wet,clear,.5).rainTint,.5);
    assert.ok(blendSky(clear,wet,.2).rainTint<.15);
  }
});
