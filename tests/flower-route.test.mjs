import test from 'node:test';
import assert from 'node:assert/strict';
import { applyHit, canHitHeart, fire, newRun, tick } from '../src/rules.js';
import { HEART } from '../src/contract.js';

const posts=[{i:0,x:410,y:350},{i:1,x:720,y:330},{i:2,x:300,y:560}];
const newGame=()=>{const run=newRun({polish:true,shifting:true,flowerRoutes:true});fire(run);return run;};
const hit=(run,i)=>applyHit(run,{type:'bumper',i,x:posts[i].x,y:posts[i].y},posts);
const swing=run=>applyHit(run,{type:'active_flip',i:0});
test('launcher and middle bud do not choose either route; left branch locks until white lotus',()=>{
  const run=newGame();
  assert.deepEqual(hit(run,1),[]);
  assert.equal(run.lit,0);
  swing(run); hit(run,0);
  assert.equal(run.route,null);
  assert.equal(hit(run,2)[0].route,'left');
  assert.equal(run.route,'left');
  assert.equal(canHitHeart(run),false);
  hit(run,1); tick(run,HEART.opening,'free');
  assert.equal(run.route,'left');
  assert.equal(canHitHeart(run),true);
  applyHit(run,{type:'heart'});
  assert.equal(run.route,null);
  assert.equal(run.routeArmed,false);
  assert.equal(run.blooms,1);
});
test('right branch wakes the lotus on its own without pretending other buds were hit',()=>{
  const run=newGame();
  swing(run);
  const extra=hit(run,1);
  assert.deepEqual(extra.map(e=>e.type),['route_open','open']);
  assert.equal(run.lit,2);
  assert.equal(run.route,'right');
  assert.equal(canHitHeart(run),false);
  tick(run,HEART.opening,'free');
  assert.equal(canHitHeart(run),true);
  hit(run,2);
  assert.equal(run.route,'right');
  assert.equal(canHitHeart(run),true);
  applyHit(run,{type:'drain'});
  assert.equal(run.route,'right','the chosen way belongs to the rack, not just this ball');
});
test('old tables are not subject to a branch choice or a required initial swing',()=>{
  const run=newRun({polish:true,shifting:true});fire(run);
  hit(run,1);
  assert.equal(run.lit,2);
  assert.equal('route' in run,false);
});

import { simulate } from '../scripts/replay-log.mjs';
import { entersCreek } from '../src/flower-route.js';

const replay=(shots,ticks)=>simulate({
  practice:false,flowerRoutes:true,gardenRacks:true,openingFeed:true,layoutSeed:4,
  commands:[[0,'launch',0,1],...shots.flatMap(([at,side,duration])=>[[at,'input',side,0],[at+duration,'input',0,0]])],
  ticks,
});
test('a real left-route shot rides the root back to the left paddle without scoring a lotus',()=>{
  const events=replay([[171,2,9],[453,2,4]],560).events;
  assert.equal(events.find(e=>e.extras?.length)?.extras[0]?.route,'left');
  const enter=events.find(e=>e.type==='root_return'),exit=events.find(e=>e.type==='rail_exit');
  assert.ok(enter&&exit&&exit.t>enter.t);
  assert.deepEqual([exit.x,exit.y],[230,880]);
  assert.ok(!events.some(e=>e.type==='heart'));
});
test('a different timing unlocks the creek, then an actual later shot enters it and strikes the lotus',()=>{
  const events=replay([[168,2,9],[377,2,4]],445).events;
  const open=events.find(e=>e.extras?.some(x=>x.type==='route_open'));
  assert.equal(open.extras[0].route,'right');
  assert.equal(open.lit & ~events[events.indexOf(open)-1].lit,4,'only the hit flower actually broke');
  assert.ok(events.find(e=>e.type==='active_flip'&&e.t>open.t));
  const enter=events.find(e=>e.type==='creek_enter'),exit=events.find(e=>e.type==='creek_exit');
  assert.ok(enter&&exit&&exit.t>enter.t);
  const heart=events.find(e=>e.type==='heart');
  assert.ok(heart.t>exit.t&&heart.blooms===1);
  assert.ok(!events.some(e=>e.type==='rail_exit'),'shortcut has no safe return');
});
test('creek entry is swept, directional, and does not vacuum a nearby or already inside ball',()=>{
  assert.equal(entersCreek(735,910,{x:730,y:896,vx:-535,vy:-1500}),true);
  assert.equal(entersCreek(735,910,{x:730,y:896,vx:-535,vy:450}),false);
  assert.equal(entersCreek(819,910,{x:814,y:896,vx:-535,vy:-1500}),false);
  assert.equal(entersCreek(716,858,{x:715,y:852,vx:-500,vy:-1500}),false);
});

test('the same left-branch run can gather every bud and strike the white lotus',()=>{
  const events=replay([[171,2,9],[453,2,4],[606,1,4],[1014,1,9]],1060).events;
  const open=events.find(e=>e.extras?.some(x=>x.type==='open'));
  assert.equal(open.lit,7);
  assert.ok(events.some(e=>e.t>open.t&&e.type==='heart'&&e.blooms===1));
});
