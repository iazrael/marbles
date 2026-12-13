import test from 'node:test';
import assert from 'node:assert/strict';
import { newRun, fire, tick, choose, options, applyHit } from '../src/rules.js';
const contact = (s,type,i)=>applyHit(s,{type,x:251,y:704,i});
function freshBall(s) { fire(s); tick(s,1/120,'free'); }
function miss(s) { tick(s,3.01,'free'); contact(s,'drain'); }

test('one save after leaving shooter, not a ball or upgrade; no double-drain',()=>{
 const s=newRun(); assert.equal(fire(s).type,'launch'); assert.equal(fire(s),null);
 tick(s,5,'launch'); assert.equal(s.protection,0);
 tick(s,.03,'free');
 contact(s,'bumper',1); contact(s,'ramp');
 assert.equal(contact(s,'drain')[0].type,'save');
 assert.equal(s.number,1); assert.equal(s.phase,'ready'); assert.equal(s.lit,2);
 assert.equal(s.charged,false); assert.equal(s.streak,0); assert.deepEqual(options(s),[]);
 freshBall(s); contact(s,'drain'); assert.equal(s.phase,'choice');
 contact(s,'drain'); assert.equal(s.number,1);
});
test('three different lamps across balls; repeated contacts are not a free bloom',()=>{
 const s=newRun(); freshBall(s);
 contact(s,'bumper',0); assert.equal(s.score,350);
 contact(s,'bumper',0); assert.equal(s.score,550);
 for(let i=0;i<5;i++)contact(s,'bumper',0);
 assert.equal(s.lit,1); assert.equal(s.blooms,0); assert.equal(s.streak,5);
 miss(s); assert.deepEqual(options(s),['coil','magnet']); assert.equal(choose(s,'vine'),null);
 choose(s,'magnet'); assert.equal(choose(s,'coil'),null); freshBall(s);
 contact(s,'bumper',1); const score=s.score;
 assert.equal(contact(s,'bumper',2)[0].type,'bloom');
 assert.equal(s.score-score,3700); assert.equal(s.blooms,1); assert.equal(s.lit,0);
 tick(s,2.6,'free'); assert.equal(s.streak,0); assert.equal(s.bloomTime,0);
});
test('ramps charge once, bumper spends it, tower can light the whole group, no double combo',()=>{
 const s=newRun(); freshBall(s); miss(s); choose(s,'coil'); freshBall(s);
 contact(s,'ramp'); contact(s,'ramp'); assert.equal(s.charged,true);
 const first=contact(s,'bumper',0)[0];
 assert.equal(first.type,'discharge'); assert.equal(first.lamps,3); assert.equal(s.lit,3);
 assert.equal(s.streak,3); assert.equal(s.charged,false);
 contact(s,'coil'); assert.equal(s.lit,3);
 contact(s,'ramp'); const score=s.score;
 const last=contact(s,'coil');
 assert.deepEqual(last.map(x=>x.type),['discharge','bloom']);
 assert.equal(last[0].lamps,4,'do not draw arcs to previously lit lamps');
 assert.equal(s.score-score,(150+250+500)*5+3000);
 assert.equal(s.blooms,1); assert.equal(s.lit,0); assert.equal(s.streak,5);
});
test('both choice branches, finite one-shot vine, game over and fresh run',()=>{
 for (const id of ['magnet','coil']) {
  const s=newRun(); freshBall(s); miss(s); choose(s,id); freshBall(s); miss(s);
  assert.deepEqual(options(s),[id==='magnet'?'coil':'magnet','vine']);
  choose(s,'vine'); freshBall(s); assert.equal(s.shield,true);
  contact(s,'vine'); assert.equal(s.shield,false); miss(s);
  assert.equal(s.phase,'over'); assert.equal(s.number,3);
  assert.equal(choose(s,'coil'),null); assert.equal(fire(s),null);
  assert.deepEqual(newRun().modules,[]);
 }
});
test('non-scoring contacts never advance a combo; render/paused time never advances clocks',()=>{
 const s=newRun(); freshBall(s);
 for(const k of ['wall','flipper','rescue']) contact(s,k);
 assert.equal(s.score,0); assert.equal(s.streak,0);
 contact(s,'bumper',2); s.phase='paused'; const t=s.protection;
 tick(s,30,'free'); assert.equal(s.protection,t); assert.equal(s.streak,1);
 assert.deepEqual(contact(s,'drain'),[]); assert.equal(s.phase,'paused');
});
