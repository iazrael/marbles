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
  for(let i=0;i<360&&!shot.result;i++){
    const press=i>=start&&i<start+duration;
    events.push(...shot.step({left:press,right:dual&&press}));
  }
  assert.ok(shot.result);
  assert.equal(shot.acceptsPad,false);
  assert.equal(events.filter(e=>e.type==='heart').length,Number(shot.result.success));
  assert.equal(events.filter(e=>e.type==='bloom').length,Number(shot.result.success));
  assert.ok(events.every(e=>!('points' in e)));
  return Object.assign(shot,{events});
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

test('the illuminated 21-tick window teaches first-pass entries on left or dual input',()=>{
  const cue=ready(), ticks=[];
  for(let i=0;i<90;i++){
    if(cue.tapCue)ticks.push(i);
    cue.step();
  }
  assert.deepEqual(ticks,Array.from({length:21},(_,i)=>43+i));
  for(const dual of [false,true])for(const duration of [4,8,14,18,24,48,72,96,120]){
    for(let start=43;start<=63;start++){
      const shot=attempt(start,duration,dual,{reduced:dual,retry:duration===4});
      assert.equal(shot.result.success,true,'start '+start+', hold '+duration);
      assert.ok(!shot.events.some(e=>['wall','ramp','bumper'].includes(e.type)));
    }
  }
  assert.ok(attempt(2,18,true).result.success); // right bat can also win
});

test('a late entry after a rebound counts; a missed board and deflection without entry do not',()=>{
  const late=attempt(64,4);
  assert.equal(late.result.success,true);
  assert.ok(late.events.findIndex(e=>e.type==='bumper')<late.events.findIndex(e=>e.type==='heart'));
  assert.ok(late.events.some(e=>e.type==='bumper'));
  assert.equal(attempt(66,4).result.reason,'obstacle');
  assert.equal(attempt(74,4).result.reason,'ramp');
  assert.equal(attempt(30,4).result.reason,'missed'); // old midpoint cue caused this
  assert.equal(attempt(0,120).result.reason,'missed');
  const paused=ready();
  for(let i=0;i<47;i++)paused.step();
  assert.equal(paused.tapCue,true);
  paused.phase='paused';
  for(let i=0;i<90;i++){assert.equal(paused.tapCue,false);paused.step();}
  paused.phase='playing';
  assert.equal(paused.tapCue,true);
  paused.step({left:true});
  assert.equal(paused.tapCue,false);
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
    assert.equal(shot.tapCue,false);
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
  assert.equal(attempt(66,4).result.reason,'obstacle');
  assert.equal(attempt(Infinity).result.reason,'missed');
});
