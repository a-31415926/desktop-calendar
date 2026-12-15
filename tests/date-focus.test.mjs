import test from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import {dateFocus,observation} from '../src/weather/dateFocus.ts';
const now=Date.parse('2026-12-15T09:28:00+08:00');
const data={forecast:{daily:{time:['2026-12-21','2026-12-15']},current:{temperature_2m:0,weather_code:104}}};
const get=d=>dateFocus(dayjs(d),now,data);

test('future holiday and shifted workday keep date and count beyond forecast',()=>{
  assert.equal(get('2026-12-30').offset,15);
  const jan=get('2027-01-01');
  assert.equal(jan.offset,17);
  assert.equal(jan.holidayText,'元旦假期第 1 天');
  assert.match(jan.note,/12月21日/);
  assert.equal(get('2027-02-14').holidayText,'春节调休上班');
  assert.equal(get('2027-02-14').kind,'work');
  assert.match(get('2027-02-04').event,/立春/);
});
test('past, missing day and failed daily endpoint never imply future coverage',()=>{
  assert.equal(get('2026-12-14').offset,-1);
  assert.equal(get('2026-12-14').note,'暂无历史天气');
  assert.equal(get('2026-12-17').note,'暂无该日预报');
  assert.equal(dateFocus(dayjs('2027-01-01'),now,{forecast:{sectionErrors:{daily:'offline'}}}).note,'每日预报获取失败');
});
test('observation keeps real zeroes and omits missing or failed data',()=>{
  assert.equal(observation(data,0),'阴 0° · AQI 0');
  assert.equal(observation(data,null),'阴 0°');
  assert.equal(observation(null,22),'');
  assert.equal(observation({forecast:{...data.forecast,sectionErrors:{current:'offline'}}},30),'');
});
