export const sizes = { compact: 82, standard: 91, large: 100 } as const;
export type CalendarSize = keyof typeof sizes | number;
export type Motion = 'static' | 'gentle' | 'standard' | 'rich';
export interface Appearance {
  size: CalendarSize;
  text: number;
  motion: Motion;
  palette: 'auto' | 'light' | 'dark';
}
export const defaults: Appearance = {
  size: 'standard',
  text: 100,
  motion: 'standard',
  palette: 'auto',
};
export function normalSize(raw: unknown): CalendarSize {
  if (raw === 'compact' || raw === 'standard' || raw === 'large') return raw;
  const n = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  return typeof n === 'number' && Number.isFinite(n)
    ? Math.max(75, Math.min(110, Math.round(n)))
    : defaults.size;
}
export function sizePercent(size: CalendarSize) {
  return typeof size === 'number' ? size : sizes[size];
}
export function normalizeView(a: Partial<Appearance>): Appearance {
  const { size, text, motion, palette } = a;
  return {
    size: normalSize(size),
    text:
      typeof text === 'number' && Number.isFinite(text)
        ? Math.max(90, Math.min(110, Math.round(text)))
        : 100,
    motion: motion === 'static' || motion === 'gentle' || motion === 'rich' ? motion : 'standard',
    palette: palette === 'light' || palette === 'dark' ? palette : 'auto',
  };
}
export function resolveTheme(palette: Appearance['palette'], hour: number) {
  return palette === 'auto' ? (hour >= 18 || hour < 6 ? 'dark' : 'light') : palette;
}
