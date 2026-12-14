import test from 'node:test';
import assert from 'node:assert/strict';
import {syncPopupReady} from '../src/utils/popupTransitions.ts';

test('first click survives a failed ready notification and snapshot retry does not consume another click', async () => {
  let sent=0, reads=0;
  const delays=[];
  const state=await syncPopupReady(
    async ()=>{ if(++sent===1)throw Error('not ready'); },
    async ()=>{ if(++reads===1)throw Error('reading');return {visible:true,epoch:7}; },
    ()=>false, async ms=>{delays.push(ms);},
  );
  assert.deepEqual(state,{visible:true,epoch:7});
  assert.deepEqual(delays,[125,250]);
  assert.equal(sent,2);
  assert.equal(reads,2);
});
test('ready retries stop on unmount and permanent failures are bounded',async ()=>{
  let calls=0, stopped=false;
  const fail=async ()=>{calls++;throw Error('offline');};
  const state=await syncPopupReady(fail,fail,()=>stopped,async()=>{stopped=true;});
  assert.equal(state,undefined);
  assert.equal(calls,1);
  await assert.rejects(syncPopupReady(fail,fail,()=>false,async()=>{}), /offline/);
  assert.equal(calls,7);
});
