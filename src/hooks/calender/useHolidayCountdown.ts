import type { Dayjs } from 'dayjs';
import { getCalendarHoliday } from '../../utils/calendar/calendarHolidays.ts';

export type HolidayCountdownInfo =
  | { name: string; date: string; days: number }
  | { name: string; day: number; total: number; makeup?: string };

/** Use the selected date for an ongoing holiday. Only today gets a countdown. */
export function useHolidayCountdown(today: Dayjs, selected = today): HolidayCountdownInfo | null {
  if (!today.valueOf() || !selected.valueOf()) return null;
  const date = selected.startOf('day');
  const holiday = getCalendarHoliday(date);
  if (holiday?.kind === 'rest') {
    const sameBreak = (offset: number) => {
      const other = getCalendarHoliday(date.add(offset, 'day'));
      return other?.kind === 'rest' && other.name === holiday.name;
    };
    let before = 0;
    let after = 0;
    while (sameBreak(-before - 1)) before++;
    while (sameBreak(after + 1)) after++;
    const progress: HolidayCountdownInfo = {
      name: holiday.name, day: before + 1, total: before + 1 + after,
    };
    for (let offset = 1; offset <= 7; offset++) {
      const next = date.add(after + offset, 'day');
      const adjustment = getCalendarHoliday(next);
      if (adjustment?.kind === 'work' && adjustment.name === holiday.name) {
        progress.makeup = next.format('M月D日');
        break;
      }
    }
    return progress;
  }
  if (!date.isSame(today, 'day')) return null;
  for (let days = 1; days <= 365; days++) {
    const next = date.add(days, 'day');
    const upcoming = getCalendarHoliday(next);
    if (upcoming?.kind === 'rest') {
      return { name: upcoming.name, date: next.format('YYYY年M月D日'), days };
    }
  }
  return null;
}
