import { useLayoutEffect, useRef } from 'react';
import { blendSky, motionLevels, type Sky } from '../../weather/sky.ts';
import type { Motion } from '../../hooks/calender/appearance.ts';
import { cityRenderer } from './cityRenderer.ts';

interface Props {
  sky: Sky;
  motion: Motion;
  dark: boolean;
  active: boolean;
  zoom: number;
}
export default function CitySky(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const update = useRef<((p: Props) => void) | null>(null);
  useLayoutEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const paint = cityRenderer(ctx);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let { sky: target, motion, dark, active } = props;
    let state = target,
      from = target,
      start = 0,
      last = 0,
      frame = 0,
      visible = true;
    function render(now: number) {
      const level = reduced.matches ? 'static' : motion;
      const fps = motionLevels[level].fps;
      if (!visible || !active || document.hidden) return;
      if (fps && last && now - last < 1000 / fps - 1) {
        frame = requestAnimationFrame(render);
        return;
      }
      const dt = last ? Math.min(0.08, (now - last) / 1000) : 0;
      last = now;
      state = blendSky(from, target, fps ? (now - start) / 580 : 1);
      paint(state, dt, dark, level);
      if (fps && (state.city || target.city || state !== target)) frame = requestAnimationFrame(render);
    }
    const wake = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!active || !visible || document.hidden) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.min(2, (devicePixelRatio * rect.width) / 776);
      const width = Math.round(776 * ratio),
        height = Math.round(596 * ratio);
      if (width < 1 || height < 1) return;
      if (el.width !== width || el.height !== height) {
        el.width = width;
        el.height = height;
      }
      ctx.setTransform(width / 776, 0, 0, height / 596, 0, 0);
      render(performance.now());
    };
    update.current = (next) => {
      if ((Object.keys(target) as (keyof Sky)[]).some((k) => target[k] !== next.sky[k])) {
        from = state;
        target = next.sky;
        start = performance.now();
      }
      active = next.active;
      dark = next.dark;
      motion = next.motion;
      wake();
    };
    const obs = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      wake();
    });
    obs.observe(el);
    const resize = new ResizeObserver(wake);
    resize.observe(el);
    reduced.addEventListener('change', wake);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('resize', wake);
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
      resize.disconnect();
      update.current = null;
      reduced.removeEventListener('change', wake);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('resize', wake);
    };
  }, []);
  useLayoutEffect(() => {
    update.current?.(props);
  }, [props.sky, props.motion, props.dark, props.active, props.zoom]);
  return <canvas ref={canvas} className="calendar-weather-atmosphere" aria-hidden="true" />;
}
