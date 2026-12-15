import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8');
const css = read('src/components/calendar/subs/calendarV1431.css');
const renderer = read('src/components/calendar/cityRenderer.ts');
const view = read('src/components/calendar/CalendarView.tsx');
const weather = read('src/components/calendar/subs/CalendarWeather.tsx');
const hero = read('src/components/calendar/subs/CalendarWeatherHero.tsx');
const grid = read('src/components/calendar/subs/CalendarMonthGrid.tsx');
const footer = read('src/components/calendar/subs/CalendarFooter.tsx');
const rust = read('src-tauri/src/weather.rs');
const sky = read('src/weather/sky.ts');

test('V14.31 scene canvas covers the whole popup and the calendar column is frosted', () => {
  assert.match(view, /import '\.\/subs\/calendarV1431\.css';/);
  assert.ok(view.indexOf("calendarV1431.css") > view.indexOf("calendarWeatherHero.css"));
  assert.match(view, /data-v1431/);
  assert.match(css, /canvas\.calendar-weather-atmosphere\s*\{[^}]*inset:\s*0;[^}]*width:\s*100%;[^}]*height:\s*100%;[^}]*mask-image:\s*none;/s);
  assert.match(css, /\.calendar-wide-calendar\s*\{[^}]*backdrop-filter:\s*blur\(10px\)/s);
  assert.match(css, /prefers-reduced-transparency:\s*reduce/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  // Existing wide layout contract stays untouched.
  assert.match(read('src/components/calendar/calendarWide.css'), /grid-template-columns:252px minmax\(0,1fr\)/);
});

test('scene silhouettes: unified Shanghai skyline, Shangqiu old-city gate, generic low-rise town', () => {
  assert.match(sky, /shangqiu/);
  assert.match(renderer, /skylineShanghai/);
  assert.match(renderer, /skylineShangqiu/);
  assert.match(renderer, /skylineTown/);
  assert.match(renderer, /eaveRoof/);
  // Shanghai landmarks: Oriental Pearl, Jin Mao, SWFC aperture, Shanghai Tower curve.
  for (const token of ['东方明珠', '金茂大厦', '环球金融中心', '上海中心', 'evenodd']) assert.ok(renderer.includes(token), token);
  // Shangqiu: battlements, arch gate and a two-tier roof.
  for (const token of ['拱阳门', '垛口', '拱券门洞', '重檐', '歇山顶']) assert.ok(renderer.includes(token), token);
  // Horizontal fade lives at the weather column's right edge (228–258 logical px).
  assert.match(renderer, /FADE_FROM = 228/);
  assert.match(renderer, /FADE_TO = 258/);
  // Light-theme night sky uses the dusk-blue stops only at the top, never a full dark window.
  for (const rgbStop of ['92, 114, 143', '124, 147, 176', '159, 177, 198']) assert.ok(renderer.includes(rgbStop), rgbStop);
  assert.match(renderer, /0\.34/);
  // Cold grey-blue day rain and cold silver night rain.
  assert.match(renderer, /194, 208, 224/);
  assert.match(renderer, /82, 106, 134/);
});

test('left column: role tag, compact metrics line and two failure states', () => {
  assert.match(weather, /cw-place-pin/);
  assert.match(weather, /cw-role-tag/);
  assert.match(hero, /wh-badge/);
  assert.match(sky, /shangqiu/);
  assert.match(css, /\.cw-metrics\s*\{/);
  assert.match(css, /\.cw-metrics \.cw-glance-air/);
  assert.match(weather, /cw-metrics/);
  assert.match(weather, /weatherFailure\(/);
  assert.match(weather, /rainSummary\(/);
  assert.match(weather, /cw-failure-bar/);
  assert.match(weather, /cw-failure-card/);
  assert.match(weather, /更新失败，当前显示/);
  assert.match(weather, /cw-failure-actions/);
  // Role is user-editable in settings and optional.
  assert.match(weather, /角色（可选）/);
  assert.match(weather, /maxLength=\{8\}/);
  assert.match(rust, /pub role: String/);
  assert.match(rust, /#\[serde\(default\)\]\s*pub role: String/);
  assert.match(rust, /fn upgrade_place_roles/);
  assert.match(rust, /l\.role\.chars\(\)\.count\(\) > 8/);
});

test('calendar: today solid / selected outline, corner rest-work badges, no in-cell weather, compact title', () => {
  assert.doesNotMatch(grid, /calendar-cell-weather/);
  assert.doesNotMatch(grid, /calendar-today-mark/);
  assert.match(grid, /weather\.rainNow/);
  assert.match(css, /\[aria-current="date"\][^{]*\{[^}]*background:\s*var\(--accent\)/s);
  assert.match(css, /\[data-selected="true"\]:not\(\[aria-current="date"\]\)\s*\{[^}]*background:\s*transparent[^}]*border:\s*2px solid var\(--accent\)/s);
  assert.match(css, /\[data-holiday-badge\]\s*\{[^}]*top:\s*2px;[^}]*right:\s*3px;/s);
  assert.match(css, /\[data-other-month\]\s*\{\s*opacity:/);
  assert.match(css, /\[data-month-nav\] > div:first-child\s*\{[^}]*18px/s);
});

test('footer: yi/ji colour marks with accessible contrast and near-holiday emphasis only', () => {
  assert.match(footer, /data-near=\{countdown\.days <= 15/);
  assert.match(footer, /trigger=\{\['hover', 'click'\]\}/);
  assert.match(css, /color:\s*#4f6678/);
  assert.match(css, /\[class\*="yiBadge"\]/);
  assert.match(css, /\[class\*="jiBadge"\]/);
  assert.match(css, /\[data-holiday-countdown\]\[data-near="true"\]/);
});
