import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
import { projectY } from '../src/render.js';
import { createPhysics, magneticLip } from '../src/physics.js';
import { createGuide } from '../src/aim.js';
import { STEP, W, HEART } from '../src/contract.js';
import { applyHit, canHitHeart, choose, fire, newRun, tick } from '../src/rules.js';

function both(...taps) {
  const holds=[[0,500],...taps.map(n=>[n,n+18])];
  return {power:0,left:holds,right:holds};
}
const count=(result,type)=>result.events.filter(e=>e.type===type).length;
const run=(shot,options)=>replay({launches:[shot]},{polish:true,...options});

test('all three lamps expose the heart; no automatic payout, even on the scoring shot',()=>{
  const shot={power:0,right:[[177,195]]};
  const old=run(shot,{polish:false});
  const next=run(shot);
  assert.equal(count(old,'bloom'),1);
  assert.equal(count(next,'bloom'),0);
  assert.equal(next.game.lit,7);
  assert.equal(next.game.blooms,0);
  assert.equal(next.events.find(e=>e.step===224).points,old.events.find(e=>e.step===224).points-3000);
  assert.equal(next.game.score,3500); // remaining lit prevents re-lighting the next lamp for free
});

test('one-hand actual upward shot after opening: consecutive inputs win with or without tracking',()=>{
  for(const start of [658,659,660,661,...Array.from({length:12},(_,i)=>684+i)]){
    const shot=both(start<680?537:554,start);
    const plain=run(shot),metered=run(shot,{observe:true,aim:true});
    assert.equal(count(plain,'bloom'),1,'third tap '+start);
    assert.equal(plain.game.blooms,1);
    assert.deepEqual(plain.game,metered.game);
    assert.deepEqual(plain.events,metered.events);
    assert.equal(metered.stats.totals.blooms,1);
    assert.ok(plain.events.find(e=>e.type==='bloom').step>start);
  }
});

test('protect, grow, and new launch carry the unlocked target but no stale shot',()=>{
  const s=newRun({polish:true});
  fire(s);tick(s,STEP,'free');
  for(let i=0;i<3;i++)applyHit(s,{type:'bumper',i});
  assert.equal(s.lit,7);assert.equal(s.blooms,0);
  applyHit(s,{type:'drain'});assert.equal(s.phase,'ready');assert.equal(s.lit,7);
  fire(s);tick(s,STEP,'free');applyHit(s,{type:'drain'});
  assert.equal(s.phase,'choice');choose(s,'coil');fire(s);
  assert.equal(s.lit,7);assert.equal(s.blooms,0);
  applyHit(s,{type:'ramp'});
  assert.deepEqual(applyHit(s,{type:'coil'}),[]);
  assert.equal(s.discharges,0);
  assert.equal(newRun({polish:true}).lit,0);
});

test('vine grants a controllable right cradle, not a free lamp, discharge or second save',()=>{
  for(const first of ['magnet','coil'])for(let power=0;power<=100;power++){
    const p=createPhysics({polish:true}), guide=createGuide();
    const modules=[first,'vine'];
    let saved=-1,cradled=false;
    p.launch(power/100);
    for(let n=0;n<2200;n++){
      const input={modules,shield:true,right:saved>=0&&n>=saved+28&&!cradled};
      const events=p.step(STEP,input);
      for(const e of events){
        if(e.type==='vine'){assert.equal(saved,-1);saved=n;}
        if(saved>=0&&!cradled)assert.ok(!['magnet','ramp','coil','bumper','drain','rescue'].includes(e.type),e.type);
      }
      if(guide.step(p.state,input))cradled=true;
      if(p.state.ball.mode==='drained')break;
    }
    assert.ok(saved>=0);assert.ok(cradled);assert.equal(p.state.ball.mode,'drained');
  }
});

test('actual powered contact after opening counts even if the button edge was earlier',()=>{
  const late=both(554,634,651);
  late.right[2][1]=646; // both flippers share the one-handed input
  const won=run(late,{observe:true});
  assert.equal(won.events.find(e=>e.type==='heart')?.step,677);
  assert.equal(won.stats.shots.at(-1).first,'heart');
  const early=run(both(557,639),{observe:true});
  assert.equal(early.events.find(e=>e.type==='open')?.step,604);
  assert.equal(early.stats.shots.at(-1).tick,648); // after opening, but pressed before
  assert.equal(early.events.find(e=>e.type==='heart')?.step,667);
  assert.equal(count(run(both(557,634)),'heart'),0);
});

test('a genuinely direct strike grazing the outer weak field still scores',()=>{
  const plan={choices:['magnet'],launches:[
    {power:0,right:[[177,195]]},{power:.61,right:[[198,243]]}
  ]};
  const result=replay(plan,{polish:true});
  assert.equal(count(result,'magnet'),0);
  assert.equal(count(result,'heart'),1);
  assert.equal(result.game.blooms,1);
});

test('first hit confirms the actual highlighted band, not its lingering destination',()=>{
  for(const wait of [39,44,47,83,92,101]){
    let cue,learned;
    const result=run(both(500+wait),{aim:true,observe:true,onStep(frame){
      if(frame.step===499+wait)cue=frame.hint;
      learned=frame.learned;
    }});
    const expected=wait<50?'lamp':'ramp';
    assert.equal(cue.target,expected);
    assert.equal(cue.band,wait===47?null:expected);
    assert.equal(learned,wait!==47);
    assert.match(result.stats.shots[0].first,expected==='lamp'?/^bumper/:/^ramp/);
  }
});

test('a charged coil links only unlit lamps; opening and reward are separate, repeatable events',()=>{
  const game=newRun({polish:true});
  fire(game);
  for(let round=1;round<=2;round++){
    applyHit(game,{type:'bumper',i:1});
    applyHit(game,{type:'ramp'});
    const extras=applyHit(game,{type:'coil'});
    assert.deepEqual(extras.map(e=>e.type),['discharge','open']);
    assert.equal(extras[0].lamps,0b101);
    assert.equal(game.charged,false);
    for(let n=0;n<38;n++)tick(game,STEP,'free');
    assert.equal(canHitHeart(game),false);
    assert.deepEqual(applyHit(game,{type:'heart'}),[]);
    game.phase='paused';tick(game,1,'free');game.phase='playing';
    assert.equal(canHitHeart(game),false);
    tick(game,STEP,'free');
    assert.equal(canHitHeart(game),true);
    const score=game.score;
    assert.equal(applyHit(game,{type:'heart'})[0].type,'bloom');
    assert.deepEqual(applyHit(game,{type:'heart'}),[]);
    assert.equal(game.score-score,3000);
    assert.equal(game.blooms,round);
    assert.equal(game.lit,0);
  }
});

test('magnet catches one near miss at the glass lip; original direct shot stays native',()=>{
  const dt=STEP/3;
  assert.equal(magneticLip(92,-23,-1000,-700,dt),true);
  for(const args of [[92,-23,-1000,500],[92,-23,1000,-700],[105,-23,-1000,-700],
    [92,-23,-100,-2500],[40,-23,-1000,-700],[92,0,-1000,-700]]){
    assert.equal(magneticLip(...args,dt),false);
  }
  function shot(power,start,polish){
    const right=[[start,start+18]];
    return replay({launches:[{power:0},{power,right}],choices:['magnet']},{polish});
  }
  const saved=shot(.14,153,true);
  assert.equal(count(saved,'pull'),1);
  assert.deepEqual(saved.events.filter(e=>e.launch===2&&e.step===215).map(e=>e.type),['pull','ramp']);
  assert.equal(count(shot(.14,153,false),'ramp'),0);
  const native=shot(0,161,true);
  assert.equal(count(native,'pull'),0);
  assert.equal(count(native,'ramp'),1);
  assert.deepEqual(native.events,shot(0,161,false).events);
});

test('every passive route finishes with three drains, none can steal a bloom',()=>{
  for(const choices of [['magnet','coil'],['magnet','vine'],['coil','magnet'],['coil','vine']]){
    for(let power=0;power<=100;power++){
      const launches=Array(6).fill({power:power/100});
      const r=replay({launches,choices},{polish:true});
      assert.equal(r.game.phase,'over');
      assert.equal(count(r,'drain')-count(r,'save'),3);
      assert.equal(count(r,'pull'),0);
      assert.equal(count(r,'bloom'),0);
    }
  }
});

test('heart circumference coincides with ball-centre sensing circle throughout portrait layout',()=>{
  for(const [w,h] of [[320,436],[320,568],[393,684],[393,852],[430,932]]){
    const Y=y=>projectY(y,w,h,true);
    for(let angle=0;angle<360;angle+=5){
      const theta=angle*Math.PI/180, dx=HEART.r*Math.cos(theta)*w/W;
      const dy=Y(HEART.y+HEART.r*Math.sin(theta))-Y(HEART.y);
      assert.ok(Math.abs(Math.hypot(dx,dy)-HEART.r*w/W)<1e-9);
    }
  }
});

function approachFrom(angle,{armed=true,interrupt=false,inside=false,openAtStrike=true}={}){
  const p=createPhysics({polish:true});
  p.launch(0);
  let strike=false;
  for(let t=-184;t<65;t++){
    p.step(STEP,{left:armed&&t>=51&&t<55,heart:openAtStrike});
    if(p.flips.length){strike=true;break;}
  }
  assert.equal(strike,armed);
  if(interrupt)p.step(STEP,{heart:false});
  const {ball}=p.state,dx=Math.cos(angle),dy=Math.sin(angle),distance=inside?20:HEART.r+33;
  Object.assign(ball,{x:HEART.x+dx*distance,y:HEART.y+dy*distance,
    vx:dx*(inside?1300:-1300),vy:dy*(inside?1300:-1300),mode:'free'});
  const events=[];
  for(let i=0;i<20;i++)events.push(...p.step(STEP,{heart:true}));
  return events.filter(e=>e.type==='heart').length;
}

test('a real post-open strike arms entry from every angle, including from above',()=>{
  for(let angle=0;angle<Math.PI*2;angle+=Math.PI/8)
    assert.equal(approachFrom(angle),1,'entry angle '+angle);
});

test('entry needs a fresh strike after opening, never a passive pass or exit',()=>{
  for(const angle of [0,Math.PI*1.5,Math.PI*.5]){
    assert.equal(approachFrom(angle,{armed:false}),0);
    assert.equal(approachFrom(angle,{openAtStrike:false}),0);
    assert.equal(approachFrom(angle,{interrupt:true}),0);
    assert.equal(approachFrom(angle,{inside:true}),0);
  }
});
