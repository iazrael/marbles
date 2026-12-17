import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPhysics} from '../src/physics.js';
import {tidePhase} from '../src/tide-trial.js';
test('the tide is announced before collision is available and resets in a later cycle',()=>{
 assert.equal(tidePhase(2).amount,0);
 assert.ok(tidePhase(3.6).amount>0);
 assert.ok(!tidePhase(3.6).open);
 assert.ok(tidePhase(4.2).open);
 assert.ok(!tidePhase(11.2).open);
 assert.equal(tidePhase(18.2).cycle,1);
 assert.ok(tidePhase(18.2).open);
});
test('the physical tide redirects downward crossing toward the held bank, while ebb drains normally',()=>{
 for(const [tideOpen,left,right] of [[true,true,false],[true,false,true],[false,false,false]]){
  const p=createPhysics({paired:true,polish:true,shifting:true});
  p.releaseAt(522,1170,0,1000);
  let impulse;
  for(let i=0;i<28;i++){
   const hits=p.step(undefined,{tideOpen,left,right});
   if(hits.some(e=>e.type==='tide')){impulse={...p.state.ball};break;}
  }
  if(tideOpen){
   assert.ok(impulse.vy<0);assert.equal(impulse.vx<0,left);
  }else assert.equal(p.state.ball.mode,'drained');
 }
});
