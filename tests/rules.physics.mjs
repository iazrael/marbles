// Integration tests: no position injection, mock events, or force-score API.
// Drive the charged shot, growth choices, one-use protection and vine through the real solver.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhysics } from '../src/physics.js';
import { STEP } from '../src/contract.js';
import { newRun, fire, tick, applyHit, choose, options } from '../src/rules.js';
function table() {
  const s=newRun(), p=createPhysics();
  function play(power=0, flipAt=Infinity) {
    assert.equal(s.phase,'ready');
    p.park(); fire(s); p.launch(power);
    const hits=[];
    for(let i=0; i<120*45 && s.phase==='playing'; ++i) {
      const contacts=p.step(STEP,{left:false,right:i>=flipAt&&i<flipAt+18,power:0,modules:s.modules,shield:s.shield&&!s.saver});
      tick(s,STEP,p.state.ball.mode);
      for(const e of contacts) {
        hits.push(e.type);
        hits.push(...applyHit(s,e).map(x=>x.type));
      }
    }
    assert.notEqual(s.phase,'playing','finite duration in this input scenario');
    return hits;
  }
  return {s,play};
}
test('two growth decisions, intentional charged shot and last-ball save from normal controls',()=>{
  const {s,play}=table();
  assert.ok(play(0,177).includes('bloom'));
  assert.equal(s.phase,'choice'); assert.equal(s.number,1);
  assert.deepEqual(options(s),['coil','magnet']); choose(s,'coil');
  const contacts=play(.125,251);
  assert.ok(contacts.includes('ramp'));
  assert.ok(contacts.indexOf('discharge')>contacts.indexOf('ramp'));
  assert.ok(contacts.indexOf('bloom')>contacts.indexOf('discharge'));
  assert.deepEqual(options(s),['magnet','vine']); choose(s,'vine');
  const last=play();
  assert.equal(last.filter(x=>x==='vine').length,1);
  assert.equal(s.shield,false);assert.equal(s.number,3);assert.equal(s.phase,'over');
  assert.ok(s.blooms>=2 && s.score>=6000);
});
test('a different growth branch steers the ball onto the amber ramp',()=>{
  const {s,play}=table();
  play();choose(s,'magnet');
  const contacts=play(0,161);
  assert.ok(contacts.includes('magnet'));
  assert.ok(contacts.indexOf('ramp')>contacts.indexOf('magnet'));
  assert.deepEqual(options(s),['coil','vine']);choose(s,'coil');
  play(); if(s.phase==='ready')play();
  assert.equal(s.phase,'over');
});
test('one early save, repeat same shot counts as a drain, preserving lights',()=>{
  const {s,play}=table();
  assert.ok(play(.1).includes('save'));
  assert.equal(s.phase,'ready'); assert.equal(s.saved,true);
  assert.equal(play(.1).includes('save'),false);
  assert.equal(s.phase,'choice');assert.equal(s.number,1);
  assert.notEqual(s.lit,0);
});
