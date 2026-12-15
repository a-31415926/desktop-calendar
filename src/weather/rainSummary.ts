import { timeLabel } from './model.ts';
import type { RainState } from './currentRain.ts';

export type RainTone = 'observed' | 'forecast' | 'near' | 'near-amber' | 'dry';

export interface RainBlock {
  tone: RainTone;
  title: string;
  note: string;
}

export interface RainSummaryOptions {
  isToday: boolean;
  /** 和风是否已配置；未配置时不展示降水结论，避免把「未监测」说成「无降水」。 */
  configured: boolean;
  /** 无雨/无信号时沿用 panelDetails 的干爽结论。 */
  dryTitle?: string;
  dryNote?: string;
}

/**
 * 左栏唯一的降水结论。三路信号按固定优先级展示，互不覆盖：
 * 1. 本地实况在下雨 → 「本地实况 · 当前小雨」（附短时预报持续到几点）
 * 2. 实况无雨但短时预报有雨 → 「本地预报 · 预计未来 1 小时有雨」（注明实况）
 * 3. 只有周边雷达有雨带 → 中性蓝灰「附近雷达有雨带」；有可靠 ETA 才写时间并升琥珀色
 * 4. 都没有 → 干燥结论
 */
export function rainSummary(
  rain: RainState | null | undefined,
  options: RainSummaryOptions,
): RainBlock | null {
  if (!options.isToday || !options.configured || !rain) return null;
  if (rain.observed.actual) {
    return {
      tone: 'observed',
      title: `本地实况 · 当前${rain.label}`,
      note: rain.nowcast ? `短时预报：预计持续至约 ${timeLabel(rain.nowcast.until / 1000)}` : '',
    };
  }
  if (rain.nowcast?.active) {
    return {
      tone: 'forecast',
      title: `本地预报 · ${rain.nowcast.text}`,
      note: `实况为${rain.observed.label} · ${timeLabel(rain.nowcast.from / 1000)}–${timeLabel(rain.nowcast.until / 1000)}`,
    };
  }
  if (rain.nearby?.active) {
    const eta = rain.nearby.etaCertain && rain.nearby.eta ? timeLabel(rain.nearby.eta / 1000) : '';
    return eta
      ? {
          tone: 'near-amber',
          title: '附近雷达有雨带',
          note: `预计 ${eta} 前后影响本地；当前实况仍为${rain.observed.label}`,
        }
      : {
          tone: 'near',
          title: '附近雷达有雨带',
          note: '当前位置暂未监测到降雨；是否移来及到达时间仍需观察',
        };
  }
  return { tone: 'dry', title: options.dryTitle ?? '暂无降水信息', note: options.dryNote ?? '' };
}
