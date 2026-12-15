import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { placeDisplay, placeOptionLabel } from '../src/weather/placeDisplay.ts';

const read = (p) => readFileSync(p, 'utf8');
const weather = read('src/components/calendar/subs/CalendarWeather.tsx');
const grid = read('src/components/calendar/subs/CalendarMonthGrid.tsx');
const renderer = read('src/components/calendar/cityRenderer.ts');
const view = read('src/components/calendar/CalendarView.tsx');
const css = read('src/components/calendar/subs/calendarV1433.css');

test('place role badge and option label never duplicate the role', () => {
  const place = { role: '公司', name: '静安' };
  const info = placeDisplay(place);
  assert.equal(info.role, '公司');
  assert.equal(info.name, '静安');
  assert.equal(info.full, '公司 静安');
  // Option text is just the place name, so the collapsed row shows [公司] 静安 once.
  assert.equal(placeOptionLabel(place), '静安');
  assert.equal(placeOptionLabel({ role: '', name: '静安大宁' }), '静安大宁');
  // Render the same structure the picker produces (role badge + <select> showing the selected option).
  const markup = renderToStaticMarkup(
    createElement(
      'span',
      null,
      `${info.role} `,
      createElement('select', { defaultValue: 0 }, createElement('option', { value: 0 }, placeOptionLabel(place))),
    ),
  );
  assert.equal((markup.match(/公司/g) ?? []).length, 1, markup);
  assert.match(markup, /<option value="0"[^>]*>静安<\/option>/);
  // Source contract: role badge stays outside, options only render the place name.
  assert.match(weather, /\{placeRole && <span className="cw-role-tag">\{placeRole\}<\/span>\}/);
  assert.match(weather, /<option key=\{index\} value=\{index\}>\{placeOptionLabel\(item\)\}<\/option>/);
  assert.match(weather, /placeDisplay\(place\)\.role/);
  assert.doesNotMatch(weather, /item\.role\?`\$\{item\.role\} · \$\{item\.name\}`:item\.name/);
});

test('date cells merge their tooltip and the status line has no internal prefix', () => {
  assert.match(grid, /const tip=dayWeather\?/);
  assert.match(grid, /<Tooltip key=\{cell\.dateKey\} title=\{tip\}/);
  assert.match(grid, /data-weekend=\{weekend\?'true':undefined\}/);
  assert.match(grid, /aria-label=\{tip\}/);
  assert.doesNotMatch(grid, /\btitle=\{dayWeather/);
  assert.match(grid, /cell\.date\.day\(\)===0\|\|cell\.date\.day\(\)===6/);
  assert.doesNotMatch(weather, /数据状态 · /);
  assert.match(weather, /className="cw-glance-status" role="status">\{dataIssues\.join\(' · '\)\}/);
});

test('rain block: observed rain is independent of QWeather; amber only for severe rain or official alerts', () => {
  assert.match(weather, /const observedAvailable = !!data\?\.forecast\?\.current;/);
  assert.match(weather, /const nowcastAvailable = provider === 'qweather' && !!data\?\.qweatherConfigured && rainIsFresh\(data, clock\);/);
  assert.match(weather, /observedAvailable,\s*nowcastAvailable,/);
  assert.match(weather, /severeRain\(rainNow\) \|\| attention\?\.kind === 'official'/);
  assert.match(weather, /\{view\.isToday&&rainBlock&&<div className="cw-rain-block"/);
  assert.doesNotMatch(weather, /selected\.isToday&&data\?\.qweatherConfigured&&rainBlock/);
  assert.match(weather, /h\.probability > 0 \? undefined : 'cw-prob-zero'/);
});

test('renderer: lighter day rain, lower-left fade-out, lifted skyline with horizon mist and feathered clouds', () => {
  assert.match(renderer, /const streak = night > 0\.5 \? 0\.62 \+ 0\.34 \* z : 0\.28 \+ 0\.17 \* z;/);
  assert.match(renderer, /const RAIN_FADE_START = 260;/);
  assert.match(renderer, /const RAIN_FADE_END = 304;/);
  assert.match(renderer, /const lowMask = px <= 300 \? clamp\(\(RAIN_FADE_END - py\) \/ \(RAIN_FADE_END - RAIN_FADE_START\)\) : 1;/);
  // V14.34 supersedes the lift/mist geometry: landmarks sit in the open sky right of the temperature.
  assert.match(renderer, /const LANDMARK_BASE_Y = 190;/);
  assert.match(renderer, /const LANDMARK_MIST_TOP = 156;/);
  assert.match(renderer, /const mist = ctx\.createLinearGradient\(0, LANDMARK_MIST_TOP, 0, H\)/);
  assert.match(renderer, /function cloudPuff/);
  assert.match(renderer, /createRadialGradient\(0, -0\.28, 0\.05, 0, 0, 1\)/);
  const bank = renderer.slice(renderer.indexOf('function cloudBank'), renderer.indexOf('export function cityRenderer'));
  assert.doesNotMatch(bank, /bezierCurveTo/);
});

test('V14.33 liquid glass layer loads after V14.31 and covers panel, capsules, today and weekend tints', () => {
  assert.match(view, /import '\.\/subs\/calendarV1433\.css';/);
  assert.ok(view.indexOf('calendarV1433.css') > view.indexOf('calendarV1431.css'));
  assert.match(view, /data-v1431 data-v1433/);
  assert.match(css, /backdrop-filter:\s*blur\(18px\)\s+saturate\(175%\)\s+brightness\(1\.04\)/);
  assert.match(css, /inset 0 1px 0 rgba\(255, 255, 255, 0\.78\)/);
  assert.match(css, /linear-gradient\(138deg, rgba\(255, 255, 255, 0\.5\)/);
  assert.match(css, /\[class\*="headerBtn"\]\s*\{[^}]*border-radius:\s*999px/s);
  assert.match(css, /\.cw-role-tag\s*\{[^}]*border-radius:\s*999px/s);
  assert.match(css, /\[data-month-nav\] button\s*\{[^}]*border-radius:\s*999px/s);
  assert.match(css, /\.cw-rain-block\s*\{[^}]*border-radius:\s*11px/s);
  assert.match(css, /\.cw-rain-block::after/);
  assert.match(css, /radial-gradient\(120% 72% at 30% -4%[\s\S]{0,260}var\(--accent\) !important/);
  assert.match(css, /--weekend:\s*#b45852/);
  assert.match(css, /\[data-weekend="true"\][^{]*\{[^}]*color:\s*var\(--weekend\)\s*!important/s);
  assert.match(css, /--weekend:\s*#e7a9a2/);
  assert.match(css, /\.cw-rain-block\[data-rain-tone="observed"\]:not\(\[data-rain-wet="true"\]\)\s*\{[^}]*border-left:\s*3px solid #3b78ad/s);
  assert.match(css, /\.wh-temperature\s*\{[^}]*font-size:\s*calc\(42px \* var\(--reading, 1\)\)/s);
  assert.match(css, /small\.cw-prob-zero\s*\{[^}]*opacity:\s*0\.82/s);
  assert.match(css, /prefers-reduced-transparency:\s*reduce/);
  assert.match(css, /\[data-theme="dark"\] \.calendar-wide-calendar/);
});
