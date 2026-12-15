import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherErrorInfo, weatherFailure } from '../src/weather/weatherErrors.ts';

const now = Date.parse('2026-12-15T10:40:00+08:00');

test('backend failures map to four actionable causes without leaking raw text as the title', () => {
  assert.equal(weatherErrorInfo('凭证或接口权限不可用，请检查和风设置').kind, 'auth');
  assert.equal(weatherErrorInfo('天气接口或位置不可用，请检查和风 Host 和接口权限').kind, 'auth');
  assert.equal(weatherErrorInfo('API Key 格式不正确').kind, 'auth');
  assert.equal(weatherErrorInfo('请求达到限额，请稍后刷新').kind, 'rate');
  assert.equal(weatherErrorInfo('连接天气服务失败，请检查网络').kind, 'network');
  assert.equal(weatherErrorInfo('request timed out').kind, 'network');
  assert.equal(weatherErrorInfo('地点不存在').kind, 'location');
  assert.equal(weatherErrorInfo('天气服务暂不可用（503）').kind, 'service');
  assert.equal(weatherErrorInfo('something odd').kind, 'unknown');
  assert.equal(weatherErrorInfo(''), null);
  assert.equal(weatherErrorInfo(null), null);
  for (const message of ['凭证或接口权限不可用，请检查和风设置', '请求达到限额，请稍后刷新', '连接天气服务失败，请检查网络']) {
    const info = weatherErrorInfo(message);
    assert.ok(info.title.length > 0 && !info.title.includes('请检查'));
    assert.ok(info.hint.length > 0);
  }
});

test('cached failure keeps the last good data and records its timestamp', () => {
  const data = { forecast: { current: { temperature_2m: 8 } }, forecastFetchedAt: now / 1000 - 3600, forecastError: null };
  const failed = weatherFailure(data, '连接天气服务失败，请检查网络', now);
  assert.equal(failed.mode, 'cached');
  assert.equal(failed.at, data.forecastFetchedAt);
  assert.equal(failed.info.kind, 'network');
  // A request-level error also greys out cached data.
  const requestFailed = weatherFailure(data, '请求达到限额，请稍后刷新', now);
  assert.equal(requestFailed.mode, 'cached');
  assert.equal(requestFailed.info.kind, 'rate');
  // Background section error stored on the payload counts too.
  const payloadFailed = weatherFailure({ ...data, forecastError: '天气服务暂不可用（502）' }, '', now);
  assert.equal(payloadFailed.mode, 'cached');
  assert.equal(payloadFailed.info.kind, 'service');
});

test('failure without cache collapses to a reason instead of empty shells', () => {
  assert.equal(weatherFailure(null, '凭证或接口权限不可用，请检查和风设置', now).mode, 'empty');
  assert.equal(weatherFailure(null, '凭证或接口权限不可用，请检查和风设置', now).info.kind, 'auth');
  const noData = weatherFailure({ forecast: null, forecastFetchedAt: 0, forecastError: '连接天气服务失败' }, '', now);
  assert.equal(noData.mode, 'empty');
  assert.equal(noData.info.kind, 'network');
  // Healthy payloads and empty errors never enter a failure state.
  assert.equal(weatherFailure({ forecast: { current: {} }, forecastFetchedAt: now / 1000, forecastError: null }, '', now).mode, 'none');
  assert.equal(weatherFailure(null, '', now).mode, 'none');
  assert.equal(weatherFailure(null, '   ', now).mode, 'none');
});
