import { timeLabel, weatherIntensity } from './model.ts';
import type { RainState } from './currentRain.ts';

export type RainTone = 'observed' | 'forecast' | 'near' | 'near-amber' | 'dry';

export interface RainBlock {
  tone: RainTone;
  title: string;
  note: string;
}

export interface RainSummaryOptions {
  isToday: boolean;
  /**
   * 当前实况是否可用。和风与 Open-Meteo 都能提供 current；
   * 为 true 时只要实况本身是雨/雪就直接展示「本地实况」结论，不依赖和风 Key。
   */
  observedAvailable: boolean;
  /**
   * 和风分钟级短时预报是否可用于结论（仅和风且已配置、minutely 新鲜时为 true）。
   * 为 false 时只隐藏由短时预报推导的文字，不影响实况降水结论。
   */
  nowcastAvailable: boolean;
  /** 无雨/无信号时沿用 panelDetails 的干爽结论（仅短时预报可用时展示）。 */
  dryTitle?: string;
  dryNote?: string;
}

/**
 * 左栏唯一的降水结论。三路信号按固定优先级展示，互不覆盖：
 * 1. 本地实况在下雨/雪 → 「本地实况 · 当前小雨」（短时预报可用时附持续到几点）
 * 2. 实况无雨但短时预报有雨 → 「本地预报 · 预计未来 1 小时有雨」（注明实况）
 * 3. 只有周边雷达有雨带 → 中性蓝灰「附近雷达有雨带」；有可靠 ETA 才写时间并升琥珀色
 * 4. 都没有 → 干燥结论（短时预报不可用时保持静默，避免把「未监测」说成「无降水」）
 */
export function rainSummary(
  rain: RainState | null | undefined,
  options: RainSummaryOptions,
): RainBlock | null {
  if (!options.isToday || !rain) return null;
  if (rain.observed.actual && options.observedAvailable) {
    return {
      tone: 'observed',
      title: `本地实况 · 当前${rain.label}`,
      note:
        options.nowcastAvailable && rain.nowcast
          ? `短时预报：预计持续至约 ${timeLabel(rain.nowcast.until / 1000)}`
          : '',
    };
  }
  if (options.nowcastAvailable && rain.nowcast?.active) {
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
  if (!options.nowcastAvailable || !options.dryTitle) return null;
  return { tone: 'dry', title: options.dryTitle, note: options.dryNote ?? '' };
}

/**
 * 是否属于需要琥珀强调的强降水：雷暴或大雨/暴雨及以上。
 * 普通小雨/中雨走冷雨蓝，不再使用琥珀警示底；官方预警由调用方另行判断。
 */
export function severeRain(rain: RainState | null | undefined): boolean {
  if (!rain?.observed.actual || rain.observed.code == null) return false;
  return rain.observed.scene === 'storm' || weatherIntensity(rain.observed.code) === 'heavy';
}
