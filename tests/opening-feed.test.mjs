import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import { applyHit,newRun,fire,tick } from '../src/rules.js';
import { simulate } from '../scripts/replay-log.mjs';

function survey(power,feed,shifting=true,modules=[]){
  let t=0;
  const events=[],impacts=[];
  const p=createPhysics({polish:true,shifting,layoutSeed:3086907692,
    onImpact:(sub,type,i,b,vx,vy,speed)=>impacts.push({t,sub,type,i,x:b.x,y:b.y,speed})});
  p.launch(power,{feed});
  for(;t<1400&&p.state.ball.mode!=='drained';t++){
    for(const e of p.step(STEP,{modules}))events.push({t,...e});
  }
  return {events,impacts};
}

test('same weak opening returns the same ball to the playable right blade, not the shooter',()=>{
  const before=survey(.11875,false),after=survey(.11875,true);
  assert.ok(!before.impacts.some(e=>e.type==='flipper'));
  assert.equal(before.events.find(e=>e.type==='drain').t,195);
  const feed=after.events.filter(e=>e.type==='launch_feed');
  assert.equal(feed.length,1);
  assert.equal(feed[0].t,188);
  const pad=after.impacts.find(e=>e.type==='flipper');
  assert.equal(pad.i,1);
  assert.ok(pad.x>680&&pad.x<780&&pad.speed>500);
  assert.ok(pad.t-feed[0].t>=120,'readable time to react');
  assert.equal(after.events.filter(e=>e.type==='drain').length,1,'not permanent protection');
  assert.deepEqual(after.impacts.filter(e=>e.t<feed[0].t),before.impacts.filter(e=>e.t<feed[0].t));
});

test('initial rack receives a meaningful flipper contact throughout the plunger range',()=>{
  for(let n=0;n<=100;n++){
    const {events,impacts}=survey(n/100,true);
    assert.ok(impacts.some(e=>e.type==='flipper'&&e.speed>=120),'power '+n);
    assert.ok(events.filter(e=>e.type==='launch_feed').length<=1,'power '+n);
  }
});

test('a playable opening is untouched and archive physics ignores the option',()=>{
  for(const force of [0,.4,.54,1])assert.deepEqual(survey(force,true),survey(force,false));
  for(const force of [.1,.4,.98])assert.deepEqual(survey(force,true,false),survey(force,false,false));
});

test('feeding consumes only the opening protection, not a ball, score or planted vine',()=>{
  const run=newRun({polish:true,shifting:true});
  run.modules=['coil','vine'];run.hasVine=run.shield=true;
  run.lit=1;run.score=500;
  fire(run);tick(run,STEP,'free');
  applyHit(run,{type:'launch_feed'});
  assert.equal(run.phase,'playing');
  assert.equal(run.number,1);
  assert.equal(run.lit,1);
  assert.equal(run.score,500);
  assert.equal(run.saver,false);
  assert.equal(run.protection,0);
  assert.equal(run.shield,true);
  assert.equal(run.seed,null);
  applyHit(run,{type:'drain'});
  assert.equal(run.phase,'choice');
});

test('trace marker selects the launch feed without changing old recorded trajectories',()=>{
  const meta={practice:false,layoutSeed:3086907692,commands:[[0,'launch',.11875,1]],ticks:200};
  assert.ok(simulate({...meta,openingFeed:true}).events.some(e=>e.type==='launch_feed'));
  assert.ok(simulate(meta).events.some(e=>e.type==='drain'));
});
