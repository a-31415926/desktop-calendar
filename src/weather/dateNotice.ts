import type { Dayjs } from 'dayjs';
import { getAllFestivals } from '../utils/calendar/calendarFestivals.ts';
import { getCalendarHoliday } from '../utils/calendar/calendarHolidays.ts';

const PUBLIC_FESTIVALS = new Set(['元旦节', '春节', '除夕', '清明节', '劳动节', '端午节', '中秋节', '国庆节']);

/** 该日期在连续假期中的第几天（1 起）；调休上班或非假期返回 0。 */
export function holidayDayIndex(date: Dayjs): number {
  const holiday = getCalendarHoliday(date);
  if (!holiday || holiday.kind !== 'rest') return 0;
  let index = 1;
  for (let i = 1; i <= 10; i++) {
    const prev = getCalendarHoliday(date.subtract(i, 'day'));
    if (prev && prev.kind === 'rest' && prev.name === holiday.name) index++;
    else break;
  }
  return index;
}

/** 例如「1月1日 元旦节 · 假期第1天」；无节日/假期时只有「1月5日」。 */
export function dateStatusLabel(date: Dayjs): string {
  let head = date.format('M月D日');
  const festivals = getAllFestivals(date);
  const main = festivals.find((name) => PUBLIC_FESTIVALS.has(name)) ?? festivals.find((name) => name.endsWith('节')) ?? festivals[0];
  if (main) head += ` ${main}`;
  const parts = [head];
  const holiday = getCalendarHoliday(date);
  if (holiday) {
    if (holiday.kind === 'work') parts.push('调休上班');
    else parts.push(`假期第${holidayDayIndex(date) || 1}天`);
  }
  return parts.join(' · ');
}

/** 把 YYYY-MM-DD 转成「12月21日」。 */
export function monthDayLabel(key: string): string {
  const [, month, day] = key.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

/**
 * 选中日期没有可用天气（超出预报范围 / 历史日期）时的紧凑提示文案。
 * 预报范围外示例：`1月1日 元旦节 · 假期第1天 · 暂无该日预报（仅支持至12月21日）`
 */
export function dateNoticeLabel(date: Dayjs, options: { isPast: boolean; end?: string | null }): string {
  const head = dateStatusLabel(date);
  if (options.isPast) return `${head} · 暂无历史天气`;
  const support = options.end ? `（仅支持至${monthDayLabel(options.end)}）` : '';
  return `${head} · 暂无该日预报${support}`;
}
