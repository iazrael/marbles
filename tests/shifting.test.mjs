import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
import { createPhysics } from '../src/physics.js';
import { BUMPERS, STEP, R, SOCKETS, HEART } from '../src/contract.js';
import { projectY } from '../src/render.js';

const both=[[0,500],[554,572],[684,702]];
const shot={power:0,left:both,right:both};
const settings={polish:true,shifting:true,layoutSeed:17};

test('one silver ball, three lamps split into six physical posts; only a valid heart reshuffles them',()=>{
  const snapshots=[];
  const {events}=replay({launches:[shot]}, {...settings,onStep({state,step}){
    const {layout,posts}=state.pillars;
    if(posts.length&&snapshots.at(-1)?.layout!==layout)snapshots.push({layout,posts,step});
    assert.ok(!state.companion);
  }});
  assert.deepEqual(snapshots.map(s=>s.posts.length),[3,6,6]);
  assert.deepEqual(snapshots[1].posts.map(p=>p.i),[0,0,1,1,2,2]);
  assert.ok(snapshots[1].step>events.find(e=>e.type==='open').step);
  const hearts=events.filter(e=>e.type==='heart');
  assert.equal(hearts.length,1);
  assert.equal(hearts[0].points,3000);
  assert.ok(snapshots[1].step<hearts[0].step);
  assert.ok(snapshots[2].step>hearts[0].step);
  assert.notEqual(snapshots[1].layout,snapshots[2].layout);
  assert.equal(events.filter(e=>e.type==='rail_exit').length,1);
});

test('all three alternative racks support a second real heart without another rail',()=>{
  for(const [layoutSeed,catchAt,fireAt,expected] of [[17,834,1115,1140],[500,842,998,1029],[1400,841,1484,1614]]){
    const holds=[...both,[catchAt,catchAt+18],[fireAt,fireAt+18]];
    const plan={launches:[{power:0,left:holds,right:holds}]};
    const options={...settings,layoutSeed};
    const result=replay(plan,options);
    assert.deepEqual(replay(plan,{...options,aim:true}).events,result.events);
    const {events}=result;
    assert.deepEqual(events.filter(e=>e.type==='heart').map(e=>e.step),[706,expected]);
    assert.deepEqual(events.filter(e=>e.type==='rail_exit').map(e=>e.step),[797]);
    const hits=events.filter(e=>e.type==='bumper'&&e.step>706&&e.step<expected);
    assert.equal(new Set(hits.map(e=>e.i)).size,3);
    const last=[-Infinity,-Infinity,-Infinity];
    for(const {post,i,x,y,step} of hits){
      assert.equal(i,post.i);
      assert.ok(Math.abs(Math.hypot(post.x-x,post.y-y)-post.r-R)<1e-6);
      assert.ok(step-last[i]>=Math.floor(.14/STEP),'both halves share one debounce');
      last[i]=step;
    }
  }
});

test('recessed posts wait for ball clearance and survive park; not enabled in old modes',()=>{
  const p=createPhysics(settings);
  const {pillars}=p;
  pillars.onEvent({type:'open'});
  const a=pillars.state.motion.to[0];
  for(let n=0;n<90;n++)pillars.advance(STEP,{mode:'free',x:a.x+R+a.r-1,y:a.y});
  assert.equal(pillars.state.posts.length,0);
  pillars.advance(STEP,{mode:'free',x:500,y:800});
  const before=pillars.state.posts;
  assert.equal(before.length,6);
  p.park();
  pillars.onEvent({type:'open'});
  pillars.onEvent({type:'bloom'});
  assert.equal(pillars.state.posts,before);
  for(const options of [{polish:true},{...settings,polish:false},{...settings,paired:true}]){
    assert.equal(createPhysics(options).state.pillars,undefined);
  }
  assert.deepEqual(createPhysics(settings).state.pillars.posts.map(({x,y,r})=>({x,y,r})),BUMPERS);
});

test('no consecutive rack repeat or overlapping circuits; projected contact is rigid on tall screens',()=>{
  const {pillars}=createPhysics(settings);
  const seen=new Set();
  for(let n=0;n<50;n++){
    const before=pillars.state.posts;
    pillars.onEvent(n?{type:'bloom',heart:true}:{type:'open'});
    pillars.advance(1,{mode:'ready'});
    const {layout,posts}=pillars.state;
    assert.notEqual(posts,before);
    for(const p of posts)assert.ok(!before.some(b=>b.x===p.x&&b.y===p.y));
    if(seen.has(layout))continue;
    seen.add(layout);
    for(const p of posts){
      for(const q of [...posts,SOCKETS.coil,HEART]){
        if(p===q)continue;
        const gap=Math.hypot(p.x-q.x,p.y-q.y)-p.r-q.r;
        assert.ok(gap>(q.i===p.i?0:2*R),'keep routes open between circuits');
      }
      for(const [x,y] of [[813,239],[733,250]])assert.ok(Math.hypot(p.x-x,p.y-y)>p.r+R);
      for(const [w,h] of [[320,446],[393,684],[430,748]]){
        const y=v=>projectY(v,w,h,true);
        for(const d of [p.r+R,-p.r-R])assert.ok(Math.abs((y(p.y+d)-y(p.y))*1086/w-d)<1e-6);
      }
    }
  }
  assert.equal(seen.size,4);
});
