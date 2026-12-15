import { useEffect, useState } from 'react';
import { resolveTheme } from './appearance.ts';
import { setAppearance, useCalendarAppearance } from './useCalendarAppearance.ts';
import type { CalendarTheme } from '../../sync/type/configTypes.ts';

export interface UseCalendarThemeResult {
  theme: CalendarTheme;
  toggleTheme: () => Promise<void>;
  isDark: boolean;
}

export function useCalendarTheme(): UseCalendarThemeResult {
  const { palette } = useCalendarAppearance();
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    if (palette !== 'auto') return;
    const tick = () => setHour(new Date().getHours());
    tick();
    const timer = window.setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [palette]);
  const theme = resolveTheme(palette, hour);
  const toggleTheme = async () => {
    setAppearance({ palette: theme === 'light' ? 'dark' : 'light' });
  };
  return { theme, toggleTheme, isDark: theme === 'dark' };
}
