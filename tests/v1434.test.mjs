import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import dayjs from 'dayjs';
import { dateNoticeLabel, dateStatusLabel, holidayDayIndex, monthDayLabel } from '../src/weather/dateNotice.ts';

const read = (p) => readFileSync(p, 'utf8');
const weather = read('src/components/calendar/subs/CalendarWeather.tsx');
const hero = read('src/components/calendar/subs/CalendarWeatherHero.tsx');
const view = read('src/components/calendar/CalendarView.tsx');
const nav = read('src/components/calendar/subs/CalendarMonthNav.tsx');
const header = read('src/components/calendar/subs/CalendarHeader.tsx');
const renderer = read('src/components/calendar/cityRenderer.ts');
const css33 = read('src/components/calendar/subs/calendarV1433.css');
const css34 = read('src/components/calendar/subs/calendarV1434.css');

test('out-of-range notice names the date, holiday day and forecast limit', () => {
  const newYear = dayjs('2027-01-01');
  assert.equal(monthDayLabel('2027-01-01'), '1月1日');
  assert.equal(holidayDayIndex(newYear), 1);
  assert.equal(holidayDayIndex(dayjs('2027-01-02')), 2);
  assert.equal(holidayDayIndex(dayjs('2027-01-31')), 0);
  const notice = dateNoticeLabel(newYear, { isPast: false, end: '2026-12-21' });
  assert.equal(notice, '1月1日 元旦节 · 假期第1天 · 暂无该日预报（仅支持至12月21日）');
  assert.match(dateNoticeLabel(dayjs('2027-01-02'), { isPast: false, end: '2026-12-21' }), /假期第2天 · 暂无该日预报（仅支持至12月21日）/);
  assert.match(dateStatusLabel(dayjs('2027-01-31')), /调休上班/);
  assert.doesNotMatch(dateStatusLabel(dayjs('2027-01-31')), /假期第/);
  assert.match(dateNoticeLabel(dayjs('2026-12-01'), { isPast: true, end: '2026-12-21' }), /12月1日.*暂无历史天气/);
  assert.doesNotMatch(dateNoticeLabel(dayjs('2026-12-01'), { isPast: true, end: '2026-12-21' }), /仅支持至/);
});

test('selecting an unavailable date keeps today reference weather and sky', () => {
  assert.match(weather, /import \{selectedForecast\} from '\.\.\/\.\.\/\.\.\/weather\/selectedForecast\.ts';/);
  assert.match(weather, /import \{currentRain\} from '\.\.\/\.\.\/\.\.\/weather\/currentRain\.ts';/);
  assert.match(weather, /import \{dateNoticeLabel\} from '\.\.\/\.\.\/\.\.\/weather\/dateNotice\.ts';/);
  assert.match(weather, /const reference = selectedForecast\(data, todayKey, clock, currentRain\(data, clock\)\);/);
  assert.match(weather, /const referenceMode = !selected\.isToday && !selected\.available && reference\.available;/);
  assert.match(weather, /const view = referenceMode \? reference : selected;/);
  assert.match(weather, /const dateNotice = referenceMode \? dateNoticeLabel\(selectedDate, \{ isPast: selected\.isPast, end: forecastEnd \}\) : null;/);
  assert.match(weather, /badgeOverride=\{referenceMode \? '今日实况参考' : undefined\}/);
  assert.match(weather, /notice=\{dateNotice \?\? undefined\}/);
  assert.match(weather, /data-reference=\{referenceMode\|\|undefined\}/);
  assert.match(weather, /referenceMode \? '今日实况参考 · 未来六小时'/);
  assert.match(hero, /\{notice && <div className="cw-date-notice" role="status">\{notice\}<\/div>\}/);
  assert.match(hero, /const badge = badgeOverride \?\? \(isPast/);
  // 天空 / 城市剪影在超范围日期时按今日实况绘制
  assert.match(view, /const referenceToday=React\.useMemo\(\(\)=>selectedForecast\(weather,dateKey\(clock\),clock,weatherState\.rainNow\)/);
  assert.match(view, /const sceneSelected=!selected\.isToday&&!selected\.available&&referenceToday\.available\?referenceToday:selected;/);
  assert.match(view, /const sky=React\.useMemo\(\(\)=>skyFor\(weather,sceneSelected,clock\)/);
  assert.match(view, /const weatherScene=sceneSelected\.scene;/);
});

test('landmarks sit in the open sky right of the temperature and fade above the cards', () => {
  assert.match(renderer, /const LANDMARK_BASE_Y = 190;/);
  assert.match(renderer, /const LANDMARK_RIGHT = 257;/);
  assert.match(renderer, /const LANDMARK_SHANGHAI = \{ scale: 0\.56, anchorRight: 258 \};/);
  assert.match(renderer, /const LANDMARK_SHANGQIU = \{ scale: 0\.62, anchorRight: 256 \};/);
  assert.match(renderer, /const LANDMARK_TOWN = \{ scale: 0\.58, anchorRight: 258 \};/);
  assert.match(renderer, /const LANDMARK_MIST_TOP = 156;/);
  assert.match(renderer, /const LANDMARK_MIST_SOLID = 194;/);
  assert.match(renderer, /const landmark = \(skyline:[\s\S]*?ctx\.translate\(dx, dy\);[\s\S]*?ctx\.scale\(box\.scale, box\.scale\);/);
  assert.match(renderer, /landmark\(skylineShanghai, showSh, LANDMARK_SHANGHAI\);/);
  assert.match(renderer, /landmark\(skylineShangqiu, showSq, LANDMARK_SHANGQIU\);/);
  assert.match(renderer, /landmark\(skylineTown, showTown, LANDMARK_TOWN\);/);
  assert.match(renderer, /const mistAt = \(y: number\) => clamp\(\(y - LANDMARK_MIST_TOP\) \/ \(H - LANDMARK_MIST_TOP\)\);/);
  // 几何核对：上海塔顶约 y=63、右缘 257；商丘城楼顶约 y=120；底座统一在 190，柔雾 194 前完全收尾
  const base = 338;
  const shTop = 112 * 0.56 + (190 - base * 0.56);
  const shRight = 258 * 0.56 + (257 - 258 * 0.56);
  const sqTop = 225 * 0.62 + (190 - base * 0.62);
  assert.ok(shTop > 60 && shTop < 70, `shanghai top ${shTop}`);
  assert.equal(Math.round(shRight), 257);
  assert.ok(sqTop > 115 && sqTop < 125, `shangqiu top ${sqTop}`);
});

test('today-button hover keeps blue background and white text; native duplicate titles are removed', () => {
  assert.match(css33, /\[data-month-nav\] button:not\(\.calendar-back-today\):hover:not\(:disabled\)/);
  assert.doesNotMatch(css33, /\[data-month-nav\] button:hover:not\(:disabled\) \{[^}]*background:\s*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.92\)/s);
  assert.match(css34, /\[data-month-nav\] button\.calendar-back-today:hover:not\(:disabled\)[\s\S]{0,260}background: linear-gradient\(180deg, #3fa0ee, #1f7fce\) !important;/);
  assert.match(css34, /\[data-month-nav\] button\.calendar-back-today:hover:not\(:disabled\)[\s\S]{0,320}color: #fff !important;/);
  assert.match(css34, /button\.calendar-back-today span \{\s*color: #fff !important;/);
  assert.match(css34, /button\.calendar-back-today:not\(:disabled\) \{[\s\S]{0,180}linear-gradient\(180deg, #3493e6, #1b74c2\)/);
  assert.doesNotMatch(nav, /title="在月份标题上滚轮换月"/);
  assert.doesNotMatch(header, /title="窗口大小/);
});

test('probability values stay readable without hover; metrics row has its own glass backing', () => {
  assert.match(css33, /small\.cw-prob-zero\s*\{[^}]*opacity:\s*0\.82[^}]*color:\s*#6d8295/s);
  assert.match(css34, /small\.cw-prob-zero\s*\{[^}]*opacity:\s*0\.82[^}]*color:\s*#6d8295/s);
  assert.match(css34, /small:not\(\.cw-prob-zero\)\s*\{[^}]*color:\s*#0f5f9f !important;[^}]*font-weight:\s*700/s);
  assert.match(css34, /\.cw-metrics\s*\{[\s\S]{0,520}border-radius:\s*10px !important;[\s\S]{0,260}background:\s*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.68\), rgba\(255, 255, 255, 0\.42\)\) !important;/);
  assert.match(css34, /\.cw-metrics\s*\{[\s\S]{0,520}-webkit-backdrop-filter:\s*blur\(10px\) saturate\(150%\)/);
  assert.match(css34, /\.cw-metrics \.cw-fact-wind\s*\{[^}]*color:\s*#214864 !important/s);
});

test('left cards share one glass material, heading hugs the hours, panel merges with the scene', () => {
  assert.match(css34, /\.cw-glance-alert,\s*\[data-calendar-shell\]\[data-calendar-layout="wide"\]\[data-v1434\] \.cw-rain-block\s*\{[\s\S]{0,520}border-left-width:\s*3px !important;[\s\S]{0,120}border-radius:\s*10px !important;/);
  assert.match(css34, /\.cw-glance-alert,\s*\[data-calendar-shell\]\[data-calendar-layout="wide"\]\[data-v1434\] \.cw-rain-block\s*\{[\s\S]{0,620}background:\s*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.62\), rgba\(255, 255, 255, 0\.36\)\) !important;/);
  assert.match(css34, /\.cw-glance \.cw-glance-forecast\s*\{[\s\S]{0,120}flex:\s*0 0 auto !important;/);
  assert.match(css34, /\.cw-glance \.cw-glance-heading\s*\{[\s\S]{0,80}margin:\s*0 !important;/);
  assert.match(css34, /\.cw-glance \.cw-glance-hours\s*\{[\s\S]{0,160}height:\s*auto !important;[\s\S]{0,80}align-items:\s*start !important;/);
  assert.match(css34, /\.calendar-wide-calendar\s*\{[\s\S]{0,520}linear-gradient\(180deg, rgba\(251, 253, 255, 0\.44\), rgba\(244, 249, 253, 0\.54\)\) !important;/);
  assert.match(css34, /\.calendar-wide-calendar\s*\{[\s\S]{0,760}border-left:\s*1px solid rgba\(255, 255, 255, 0\.34\) !important;/);
  assert.doesNotMatch(css34, /-14px 0 30px -22px/);
});

test('holiday badges are bold, rest days get a green wash, work weekends lose the weekend red', () => {
  assert.match(css34, /\[data-day-kind="rest"\] \[data-holiday-badge\],[\s\S]{0,180}background:\s*#d4f2e3 !important;[\s\S]{0,80}color:\s*#0d6e43 !important;/);
  assert.match(css34, /\[data-day-kind="work"\] \[data-holiday-badge\]\s*\{[\s\S]{0,160}background:\s*#d94848 !important;[\s\S]{0,80}color:\s*#fff !important;/);
  assert.match(css34, /\[data-day-cell\]\[data-day-kind="rest"\]:not\(\[aria-current="date"\]\):not\(\[data-selected="true"\]\)[\s\S]{0,200}background:\s*rgba\(212, 242, 227, 0\.52\) !important;/);
  assert.match(css34, /\[data-day-cell\]\[data-day-kind="rest"\]:not\(\[data-other-month\]\):not\(\[aria-current="date"\]\):not\(\[data-selected="true"\]\):not\(\[data-day-kind="work"\]\) \[data-date-number\][\s\S]{0,420}color:\s*#0e5f43 !important;/);
  assert.match(css34, /\[data-weekend="true"\]:not\(\[data-other-month\]\):not\(\[aria-current="date"\]\):not\(\[data-selected="true"\]\):not\(\[data-day-kind="festival"\]\):not\(\[data-day-kind="work"\]\) \[data-date-number\]/);
  assert.match(css34, /\[data-weekend="true"\]\[data-day-kind="work"\]:not\(\[data-other-month\]\):not\(\[aria-current="date"\]\):not\(\[data-selected="true"\]\) \[data-date-number\]\s*\{[\s\S]{0,80}color:\s*#1f3448 !important;/);
  // 今天仍在场时角标不被压扁，角标尺寸加大到 16px
  assert.match(css34, /\[data-month-grid\] \[data-holiday-badge\]\s*\{[\s\S]{0,180}min-width:\s*16px;[\s\S]{0,120}height:\s*16px;/);
});

test('V14.34 stylesheet loads after V14.33 and keeps reduced transparency / dark fallbacks', () => {
  assert.match(view, /import '\.\/subs\/calendarV1434\.css';/);
  assert.ok(view.indexOf('calendarV1434.css') > view.indexOf('calendarV1433.css'));
  assert.match(view, /data-v1431 data-v1433 data-v1434/);
  assert.match(css34, /prefers-reduced-transparency:\s*reduce/);
  assert.match(css34, /\[data-v1434\]\[data-theme="dark"\] \.cw-metrics/);
  assert.match(css34, /\[data-v1434\]\[data-theme="dark"\] \.cw-date-notice/);
});
