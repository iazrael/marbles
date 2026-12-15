import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, HEART } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import { canPractice, createLastShot } from '../src/last-shot.js';
import { newRun } from '../src/rules.js';

function ready(options){
  const shot=createLastShot(options);
  const n=options?.retry?48:84;
  for(let i=0;i<n;i++){
    assert.equal(shot.acceptsPad,false);
    shot.step();
  }
  assert.equal(shot.acceptsPad,true);
  return shot;
}
function attempt(start,duration=18,dual=false,options={}){
  const shot=ready(options), events=[];
  for(let i=0;i<192&&!shot.result;i++){
    const press=i>=start&&i<start+duration;
    events.push(...shot.step({left:press,right:dual&&press}));
  }
  assert.ok(shot.result);
  assert.equal(shot.acceptsPad,false);
  assert.equal(events.filter(e=>e.type==='heart').length,Number(shot.result.success));
  assert.equal(events.filter(e=>e.type==='bloom').length,Number(shot.result.success));
  assert.ok(events.every(e=>!('points' in e)));
  return shot;
}

test('only a finished, fully opened non-winning greenhouse game can offer practice',()=>{
  const eligible=Object.freeze({...newRun({polish:true}),phase:'over',lit:7,number:3});
  assert.ok(canPractice(eligible));
  for(const edit of [{polish:false},{opening:STEP},{blooms:1},{lit:6},{phase:'choice'},
    {phase:'ready'},{phase:'playing'},{phase:'paused'}]){
    assert.equal(canPractice({...eligible,...edit}),false);
  }
});

test('first/retry both reproduce the original passive right bounce without sharing mutable state',()=>{
  const a=ready(), b=ready({retry:true});
  const physics=createPhysics({polish:true});
  physics.launch(0);
  for(let i=0;i<184;i++)physics.step(STEP,{heart:true});
  assert.deepEqual(a.state,physics.state);
  assert.deepEqual(b.state,physics.state);
  assert.ok(a.state.ball.x>720&&a.state.ball.vx<0);
  a.step();
  assert.notDeepEqual(a.state,b.state);
  assert.deepEqual(b.state,physics.state);
});

test('true left and dual shots enter across a continuous 21-step window, not adjacent misses',()=>{
  for(const dual of [false,true])for(const duration of [4,8,14,18,24,48,72,96,120]){
    for(let start=42;start<=64;start++){
      const shot=attempt(start,duration,dual,{reduced:dual,retry:duration===4});
      assert.equal(shot.result.success,start>=43&&start<=63,'start '+start+', hold '+duration);
    }
  }
  assert.ok(attempt(2,18,true).result.success); // right bat can also win
});

test('coaching uses direct travel, silent strikes and obstacles, not just tap timing',()=>{
  assert.equal(attempt(42).result.reason,'right');
  const late=attempt(64);
  assert.equal(late.result.reason,'left');
  assert.match(late.result.message,/早一点/);
  assert.equal(attempt(74).result.reason,'ramp');
  assert.equal(attempt(90).result.reason,'obstacle');
  assert.equal(attempt(0,120).result.reason,'missed');
  const cancelled=ready();
  cancelled.invalidate();
  for(let i=0;i<160&&!cancelled.result;i++)cancelled.step({left:i>=64});
  assert.equal(cancelled.result.reason,'left');
  assert.doesNotMatch(cancelled.result.message,/早一点/);
});

test('the diagonal rim hit is detected by the sweep, not by crossing the centreline',()=>{
  const shot=ready();
  for(let i=0;i<=82;i++)shot.step({left:i>=18&&i<36,right:i>=61&&i<81});
  assert.ok(Math.hypot(shot.state.ball.x-HEART.x,shot.state.ball.y-HEART.y)>HEART.r);
  assert.equal(shot.result,null);
  assert.deepEqual(shot.step({right:true}).map(e=>e.type),['heart','bloom']);
  assert.ok(shot.state.ball.y>HEART.y);
  assert.equal(shot.result.success,true);
});

test('idle timeout, pause and celebration are bounded; no automatic retry or second outcome',()=>{
  for(const [start,reduced,steps] of [[Infinity,false,54],[53,false,210],[53,true,90]]){
    const shot=attempt(start,4,true,{reduced});
    const {result}=shot, snapshot=structuredClone(shot.state);
    assert.equal(result.success,Number.isFinite(start));
    assert.ok(shot.trace.length>0&&shot.trace.length<=48);
    shot.phase='paused';
    for(let i=0;i<400;i++)shot.step();
    shot.phase='playing';
    for(let i=0;i<steps;i++){
      assert.equal(shot.phase,'playing');
      assert.deepEqual(shot.step({left:true}),[]);
    }
    assert.equal(shot.phase,'over');
    assert.deepEqual(shot.step({right:true}),[]);
    assert.deepEqual(shot.state,snapshot);
    assert.equal(shot.result,result);
  }
});

test('a direct rim-overlap is accepted but a wider miss and a passive bounce still fail',()=>{
  assert.equal(attempt(63).result.reason,'heart');
  assert.equal(attempt(64).result.reason,'left');
  assert.equal(attempt(Infinity).result.reason,'missed');
});
