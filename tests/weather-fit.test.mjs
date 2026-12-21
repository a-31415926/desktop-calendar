import test from 'node:test';
import assert from 'node:assert/strict';
import {fitWeatherPanel} from '../src/components/calendar/subs/weatherFit.ts';

test('measure full weather details first and restore them after alerts clear',()=>{
  const heights={roomy:374,normal:326,compact:280,minimal:235};
  const panel={clientHeight:390,dataset:{},get scrollHeight(){return heights[this.dataset.fit]}};
  for (const [height,mode] of [[390,'roomy'],[374,'roomy'],[350,'normal'],[305,'compact'],[240,'minimal'],[390,'roomy']]) {
    panel.clientHeight=height;
    fitWeatherPanel(panel);
    assert.equal(panel.dataset.fit,mode);
  }
});
test('hidden panels wait for a real measurement',()=>{
  const panel={clientHeight:0,dataset:{}};
  fitWeatherPanel(panel);
  assert.equal(panel.dataset.fit,undefined);
});
