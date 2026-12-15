import { useEffect, useState } from 'react';
import { defaults, normalizeView, type Appearance } from './appearance.ts';

const key = 'desktop-calendar-appearance-v14-29';
const legacy = 'desktop-calendar-size-v14-7';
const changed = 'calendar-view-changed';
function read(): Appearance {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return normalizeView(JSON.parse(saved));
    return normalizeView({ ...defaults, size: localStorage.getItem(legacy) as Appearance['size'] });
  } catch {
    return defaults;
  }
}

let view = read();
export function setAppearance(patch: Partial<Appearance>) {
  view = normalizeView({ ...view, ...patch });
  try {
    localStorage.setItem(key, JSON.stringify(view));
  } catch {
    /* In-memory settings still work. */
  }
  window.dispatchEvent(new Event(changed));
}
export function useCalendarAppearance() {
  const [value, setValue] = useState(() => view);
  useEffect(() => {
    const sync = () => setValue(view);
    const reload = (e: StorageEvent) => {
      if (e.key === key || e.key === legacy || e.key === null) {
        view = read();
        sync();
      }
    };
    sync();
    window.addEventListener(changed, sync);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(changed, sync);
      window.removeEventListener('storage', reload);
    };
  }, []);
  return value;
}
