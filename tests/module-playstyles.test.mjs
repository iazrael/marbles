import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
import { applyHit, newRun, fire, choose, tick, scoringOrder } from '../src/rules.js';
import { createPhysics } from '../src/physics.js';
import { STEP } from '../src/contract.js';

const zero={power:0};
const both=(power,start,end)=>({power,left:[[start,end]],right:[[start,end]]});
const play=(choices,shots,options)=>replay({choices,launches:[zero,...shots]},{polish:true,...options});
const of=(result,type)=>result.events.filter(e=>e.type===type);

test('coil primes one lamp relay per real shot, never from a launch or the post itself',()=>{
  const plain=play(['coil'],[zero]);
  assert.ok(of(plain,'coil').length);
  assert.equal(of(plain,'seed').length,0);
  const shot=both(.14,227,245);
  const link=play(['coil'],[shot],{observe:true,aim:true});
  assert.deepEqual(of(link,'seed').map(e=>[e.step,e.source]),[[304,'coil']]);
  assert.deepEqual(of(link,'discharge').map(e=>[e.step,e.lamps]),[[352,3]]);
  assert.equal(of(link,'open')[0].step,352);
  assert.equal(link.game.blooms,0);
  assert.equal(link.stats.totals.shots,1);
  assert.deepEqual(play(['coil'],[shot]).events,link.events);
  const repeat=play(['coil'],[both(0,375,393)]);
  assert.ok(of(repeat,'coil').length>=3);
  assert.equal(of(repeat,'seed').length,1);
  assert.equal(of(repeat,'discharge').length,1);
  const lit=play(['coil'],[both(0,373,391)]);
  assert.deepEqual(of(lit,'discharge').map(e=>[e.step,e.lamps]),[[419,1]]);
  assert.deepEqual(of(lit,'bumper').filter(e=>e.launch===2&&e.step>=419).map(e=>[e.step,e.points]),
    [[419,5*(100+250)],[425,5*100]]);
  assert.equal(of(play(['coil'],[shot],{polish:false}),'seed').length,0);
});

test('a vine gives one real countershot, never a free light or an automatic bloom',()=>{
  const bare=play(['coil','vine'],[zero,zero]);
  assert.equal(of(bare,'vine').length,1);
  assert.equal(of(bare,'seed').length,0);
  assert.equal(bare.game.phase,'over');
  const intervals=[[555,931],[964,982]];
  const held=play(['coil','vine'],[zero,{power:0,left:intervals,right:intervals}]);
  assert.deepEqual(of(held,'seed').map(e=>e.step),[965]);
  assert.deepEqual(of(held,'discharge').map(e=>[e.step,e.lamps]),[[1045,1]]);
  for(const shot of [both(0,680,684),{power:0,right:[[680,684]]}]){
    const result=play(['coil','vine'],[zero,shot]);
    assert.deepEqual(of(result,'seed').map(e=>[e.step,e.source]),[[683,'vine']]);
    assert.deepEqual(of(result,'discharge').map(e=>[e.step,e.lamps]),[[723,3]]);
    assert.equal(result.game.blooms,0);
    assert.equal(of(result,'vine').length,1);
    assert.equal(of(result,'open').length,1);
  }
});

test('a seed cannot stack with a ramp charge, survive a drain or pass through an open heart',()=>{
  const s=newRun({polish:true});
  const hit=(type,i)=>applyHit(s,{type,i,x:520,y:800});
  fire(s);hit('drain');choose(s,'coil');fire(s);
  hit('active_flip');hit('coil');
  assert.equal(s.seed,'coil');
  hit('ramp');assert.equal(s.seed,null);assert.equal(s.charged,true);
  hit('active_flip');assert.deepEqual(hit('coil').map(e=>e.type),['discharge','open']);
  assert.equal(s.seed,null);assert.equal(s.charged,false);
  hit('active_flip');hit('coil');assert.equal(s.seed,null);
  tick(s,1,'free');hit('heart');hit('coil');assert.equal(s.seed,null);
  hit('active_flip');hit('coil');assert.equal(s.seed,'coil');
  hit('drain');assert.equal(s.saved,true);assert.equal(s.seed,null);
  fire(s);hit('coil');assert.equal(s.seed,null);
});

test('holding the left paddle before capture redirects the magnet into a real cradle',()=>{
  const loose=play(['magnet'],[both(0,0,185)]);
  assert.deepEqual(of(loose,'magnet').map(e=>e.step),[192]);
  assert.deepEqual(of(loose,'ramp').map(e=>e.step),[244]);
  const intervals=[[0,600],[665,683]];
  const shot={power:0,left:intervals,right:intervals};
  let held;
  const route=play(['magnet'],[shot],{onStep({launch,step,state:{ball}}){
    if(launch===2&&step===599)held={...ball};
  }});
  assert.deepEqual(of(route,'magnet').filter(e=>e.cradle).map(e=>e.step),[192]);
  assert.equal(of(route,'ramp').length,0);
  assert.ok(of(route,'bumper').some(e=>e.launch===2&&e.step===714&&e.i===1));
  assert.ok(Math.abs(held.x-227)<3&&Math.abs(held.y-998)<3,JSON.stringify(held));
  assert.ok(!of(route,'bloom').length);
  assert.equal(of(play(['magnet'],[both(.14,153,171)]),'pull').length,1);
  const classic=play(['magnet'],[shot],{polish:false});
  assert.ok(!of(classic,'magnet').some(e=>e.cradle));
});

test('magnet readiness is a continuous hold, cancelled on release, pause and park',()=>{
  const p=createPhysics({polish:true});
  const held={left:true,modules:['magnet']};
  p.launch(0);
  for(let i=0;i<21;i++)p.step(STEP,held);
  assert.equal(p.state.magnetReady,false);
  p.step(STEP,held);assert.equal(p.state.magnetReady,true);
  p.cancelHold();p.step(STEP,held);assert.equal(p.state.magnetReady,false);
  for(let n=0;n<22;n++)p.step(STEP,held);
  p.step(STEP,{...held,left:false});assert.equal(p.state.magnetReady,false);
  p.park();assert.equal(p.state.magnetReady,false);
});

test('an active flip must precede coil contact even within one fixed step',()=>{
  for(const slot of [0,1]){
    const s=newRun({polish:true});
    fire(s);applyHit(s,{type:'drain'});choose(s,'coil');fire(s);
    const contact={type:'coil'},flips=[{type:'active_flip',slot}];
    const contacts=[contact];
    for(const e of scoringOrder(s,contacts,flips))applyHit(s,e);
    assert.deepEqual(contacts,[contact]); // independent observer still gets one physical impact
    assert.equal(s.seed,slot===0?'coil':null);
    assert.equal(s.streak,1);
    assert.equal(s.score,150);
  }
});

test('vine counter preserves existing power and cannot store a seed while the heart is open',()=>{
  for(const prior of ['seed','charge','open']){
    const s=newRun({polish:true});
    const hit=type=>applyHit(s,{type,x:200,y:1050});
    fire(s);hit('drain');choose(s,'coil');fire(s);hit('drain');choose(s,'vine');fire(s);
    if(prior==='seed'){hit('active_flip');hit('coil');}
    else{hit('ramp');if(prior==='open')hit('coil');}
    hit('vine');
    assert.deepEqual(hit('active_flip'),[]);
    assert.equal(s.seed,prior==='seed'?'coil':null);
    assert.equal(s.charged,prior==='charge');
    assert.equal(s.canPrime,false);
    assert.equal(s.receiving,null);
    assert.equal(s.blooms,0);
  }
});
