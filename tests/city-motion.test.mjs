import test from 'node:test';
import assert from 'node:assert/strict';
import {cityRenderer} from '../src/components/calendar/cityRenderer.ts';
import {skyFor} from '../src/weather/sky.ts';
import {selectedForecast} from '../src/weather/selectedForecast.ts';

const now=Date.parse('2026-12-15T09:28:00+08:00');
function frames(code,mode){
  const data={forecastFetchedAt:now/1000,forecast:{
    current:{weather_code:code,is_day:1,wind_speed_10m:8},
    hourly:{time:[]},daily:{time:[]}
  }};
  const sky=skyFor(data,selectedForecast(data,'2026-12-15',now),now);
  let paths=[];
  const noop=()=>{};
  const gradient=()=>({addColorStop:noop});
  const ctx=new Proxy({createRadialGradient:(x0,y0,r0)=>{ if(r0===0.05) paths.push(['cloud']); return gradient(); },createLinearGradient:gradient,
    translate:(x,y)=>paths.push(['translate',x,y]),
    lineTo:(x,y)=>paths.push(['line',x,y]),
    arc:(x,y)=>paths.push(['arc',x,y]),
    rotate:(a)=>paths.push(['rotate',a]),
    bezierCurveTo:()=>paths.push(['cloud']),
  },{get:(target,key)=>target[key]??noop});
  const draw=cityRenderer(ctx);
  draw(sky,0,false,mode);
  const initial=paths;
  paths=[];
  draw(sky,0.05,false,mode);
  return [initial,paths];
}
test('overcast drifts soft cloud puffs even with no rain',()=>{
  const [a,b]=frames(104,'standard');
  assert.ok(a.some(p=>p[0]==='cloud'));
  assert.notDeepEqual(a,b);
  const [c,d]=frames(104,'static');
  assert.deepEqual(c,d);
});
test('sun, rain and snow animate while static mode stays still',()=>{
  for(const code of [100,101,305,306,307,400,402,501]){
    const [a,b]=frames(code,'standard');
    assert.notDeepEqual(a,b);
    const [c,d]=frames(code,'static');
    assert.deepEqual(c,d);
  }
});

test('rain intensity keeps increasing in rich mode, and the glass beads only appear with rain',()=>{
  const paths=(code,mode)=>frames(code,mode)[0];
  const lines=(code)=>paths(code,'rich').filter(p=>p[0]==='line').length;
  assert.ok(lines(305)<lines(306));
  assert.ok(lines(306)<lines(307));
  const beads=(mode)=>paths(305,mode).filter(p=>p[0]==='arc').length;
  assert.ok(beads('standard')>beads('gentle'));
  assert.ok(beads('rich')>beads('standard'));
  assert.equal(paths(104,'standard').filter(p=>p[0]==='arc').length,beads('gentle'));
});
