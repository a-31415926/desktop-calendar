import type { WeatherData } from './model.ts';

export type WeatherErrorKind =
  'needs-setup' | 'auth' | 'rate' | 'network' | 'location' | 'service' | 'unknown';

export interface WeatherErrorInfo {
  kind: WeatherErrorKind;
  /** 面向用户的一句话原因。 */
  title: string;
  /** 下一步可以做什么。 */
  hint: string;
}

/**
 * 把后端/网络返回的原始错误归为四类可行动的原因：
 * 和风 Key/Host 无效、请求超限、网络或超时、未选择有效地点；其余归为服务异常。
 * 原始信息保留在 detail 中，不直接当作标题展示。
 */
export function weatherErrorInfo(message: string | null | undefined): WeatherErrorInfo | null {
  const raw = (message ?? '').trim();
  if (!raw) return null;
  if (/API\s*Key|凭证|权限|Host|qweatherapi/i.test(raw)) {
    return {
      kind: 'auth',
      title: '和风 Key 或 Host 无效',
      hint: '请到天气设置核对 API Key 与接口 Host。',
    };
  }
  if (/限额|超出.*额度|429|请求达到|rate\s*limit/i.test(raw)) {
    return {
      kind: 'rate',
      title: '天气请求超出限额',
      hint: '请稍后重试，或检查和风账户的调用额度。',
    };
  }
  if (/网络|连接|超时|timeout|timed?\s*out|offline|dns|fetch/i.test(raw)) {
    return {
      kind: 'network',
      title: '网络连接失败或超时',
      hint: '请检查网络后重试，已缓存的数据会继续保留。',
    };
  }
  if (/地点|位置|location/i.test(raw)) {
    return {
      kind: 'location',
      title: '未选择有效地点',
      hint: '请在天气设置中选择或添加一个地点。',
    };
  }
  if (/暂不可用|无法识别|服务/.test(raw)) {
    return {
      kind: 'service',
      title: '天气服务暂不可用',
      hint: '请稍后重试；若持续失败可检查和风服务状态。',
    };
  }
  return { kind: 'unknown', title: '天气获取失败', hint: '请重试，或到天气设置检查服务配置。' };
}

export interface WeatherFailure {
  /** none：无失败；cached：有缓存可灰显继续展示；empty：无缓存，折叠空壳并展示原因。 */
  mode: 'none' | 'cached' | 'empty';
  /** 缓存数据对应的获取时间（秒），仅 cached 时有值。 */
  at?: number;
  info?: WeatherErrorInfo;
}

/**
 * 区分两种异常态：
 * - 有缓存：继续显示最后一次成功的数据，但整体灰显，并在顶部说明「当前显示 HH:MM 的数据」；
 * - 无缓存：不再渲染空壳，只按错误类型给出原因与操作按钮。
 */
export function weatherFailure(
  data: Pick<WeatherData, 'forecast' | 'forecastError' | 'forecastFetchedAt'> | null,
  requestError: string,
  _clock: number,
): WeatherFailure {
  const message = (requestError || data?.forecastError || '').trim();
  if (!message) return { mode: 'none' };
  const at = data?.forecastFetchedAt ?? 0;
  const hasCache = !!data?.forecast && at > 0;
  const info = weatherErrorInfo(message) ?? undefined;
  if (hasCache) return { mode: 'cached', at, info };
  return { mode: 'empty', info };
}
