import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
import { HEART, STEP, R } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';

// Real buttons only: cradle the first ball, open the iris, then hit it.
function firstBloom(extra=[], options={}) {
  const both=[[0,500],[554,572],[684,702]];
  const frames=[];
  const result=replay({launches:[{power:0,left:[...both,...extra],right:both}]},{
    polish:true,...options,onStep({state:{ball},flips}) {
      frames.push({...ball,stroke:flips[0]?.i});
    }
  });
  const start=frames.findIndex(b=>b.mode==='return');
  const end=frames.findIndex((b,i)=>i>start&&b.mode==='free');
  return {frames,start,end,...result};
}

test('the first scoring shot gathers continuously, then rides back to a playable left exit',()=>{
  const {start,end,frames,events,game}=firstBloom();
  assert.equal(start,706);
  assert.equal(start,events.find(e=>e.type==='heart').step);
  assert.ok((end-start)*STEP>=.7&&(end-start)*STEP<=.85);
  assert.deepEqual(events.filter(e=>e.step>=start&&e.step<=end).map(e=>e.type),['heart','bloom','rail_exit']);
  assert.equal(game.blooms,1);
  assert.equal(events.find(e=>e.type==='heart').points,3000);
  assert.ok(frames.slice(start,end).some(b=>Math.hypot(b.x-HEART.x,b.y-HEART.y)<1));
  for(let i=start+1;i<end;i++){
    const a=frames[i-1],b=frames[i];
    assert.ok(b.progress>a.progress&&b.progress<=1);
    assert.ok(Math.hypot(b.x-a.x,b.y-a.y)<R/2);
  }
  const exit=frames[end];
  assert.ok(Math.hypot(exit.x-230,exit.y-880)<5);
  assert.ok(Math.abs(exit.vx-80)<1&&Math.abs(exit.vy-480)<10);
  assert.ok(!frames.slice(start).some(b=>b.stroke!==undefined));
  assert.equal(game.phase,'choice');
  assert.equal(events.at(-1).type,'drain');
  assert.ok(!events.slice(events.findIndex(e=>e.type==='bloom')+1).some(e=>e.points));
});

test('the return supplies a chance, not an automatic strike; aiming and observation are passive',()=>{
  const {end,frames}=firstBloom();
  assert.ok(end>700);
  assert.deepEqual(firstBloom([],{observe:true,aim:true}).frames,frames);
  const held=firstBloom([[end-24,end+240]]);
  const pocket=held.frames[end+210];
  assert.ok(Math.abs(pocket.x-227)<3&&Math.abs(pocket.y-998)<3);
  for(let delay=37;delay<=60;delay++){
    const start=end+delay;
    const tapped=firstBloom([[start,start+4]]);
    assert.ok(tapped.frames.slice(start,start+15).some(b=>b.stroke===0),String(delay));
    assert.ok(tapped.frames.slice(start,start+150).some(b=>b.y<650),String(delay));
  }
});

test('practice-style physics can hit the heart without return rail, and park cancels a ride',()=>{
  for(const returnRail of [false,true]){
    const p=createPhysics({polish:true});
    p.launch(0);
    const events=[];
    for(let t=-184;t<92;t++){
      events.push(...p.step(STEP,{heart:true,returnRail,left:t>=51&&t<55}));
      if(events.some(e=>e.type==='heart'))break;
    }
    assert.equal(events.at(-1).type,'heart');
    assert.equal(p.state.ball.mode,returnRail?'return':'free');
    p.park();
    for(let t=0;t<120;t++)assert.deepEqual(p.step(STEP),[]);
    assert.equal(p.state.ball.mode,'ready');
  }
});

test('a second heart on the same or next ball still scores, but only a new run grants another ride',()=>{
  const shot=(power,...holds)=>({power,left:holds,right:holds});
  const base=[[0,500],[554,572],[684,702]];
  for(const launches of [
    [shot(0,...base,[838,856],[1039,1057])],
    [shot(0,...base),shot(.02,[237,255],[604,622])]
  ]){
    const {game,events}=replay({launches,choices:['coil']},{polish:true});
    assert.equal(game.blooms,2);
    const hits=events.filter(e=>e.type==='heart');
    assert.deepEqual(hits.map(e=>e.points),[3000,3000]);
    assert.equal(hits[1].ball,launches.length);
    assert.deepEqual(events.filter(e=>e.type==='rail_exit').map(e=>e.ball),[1]);
    const classic=replay({launches,choices:['coil']});
    assert.ok(!classic.events.some(e=>e.type==='rail_exit'));
  }
});
