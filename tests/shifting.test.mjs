import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
import { createPhysics } from '../src/physics.js';
import { BUMPERS, STEP, R, SOCKETS, HEART, RAMP } from '../src/contract.js';
import { applyHit, canHitHeart, fire, lampCount, lampMask, leafCount, newRun, tick } from '../src/rules.js';
import { projectY } from '../src/render.js';

const both=[[0,500],[554,572],[684,702]];
const shot={power:0,left:both,right:both};
const settings={polish:true,shifting:true,layoutSeed:17};

test('one silver ball, no split on open, only an actual heart moves three intact posts',()=>{
  const snapshots=[];
  const {events}=replay({launches:[shot]}, {...settings,onStep({state,step}){
    const {layout,posts}=state.pillars;
    if(posts.length&&snapshots.at(-1)?.layout!==layout)snapshots.push({layout,posts,step});
    assert.ok(!state.companion);
  }});
  const hearts=events.filter(e=>e.type==='heart');
  assert.deepEqual(hearts.map(e=>e.step),[706]);
  assert.equal(hearts[0].points,3000);
  assert.deepEqual(snapshots.map(s=>s.posts.length),[3,3]);
  assert.ok(snapshots[1].step>hearts[0].step);
  assert.equal(events.filter(e=>e.type==='rail_exit').length,1);
});

test('all four seeded racks support a second heart with real one-hand input',()=>{
  const seen=new Set();
  for(const [layoutSeed,catchAt,fireAt,expected] of [[17,828,996,1017],[500,828,1098,1184],[800,836,1155,1300],[1400,837,1086,1127]]){
    const holds=[...both,[catchAt,catchAt+18],[fireAt,fireAt+18]];
    const plan={launches:[{power:0,left:holds,right:holds}]};
    const options={...settings,layoutSeed};
    const {events}=replay(plan,{...options,onStep({state,step}){
      if(step===800)seen.add(state.pillars.layout);
    }});
    assert.deepEqual(replay(plan,{...options,aim:true}).events,events);
    assert.deepEqual(events.filter(e=>e.type==='heart').map(e=>e.step),[706,expected]);
    assert.deepEqual(events.filter(e=>e.type==='rail_exit').map(e=>e.step),[797]);
    for(const {post,i,x,y} of events.filter(e=>e.type==='bumper')){
      assert.equal(i,post.i);
      assert.ok(Math.abs(Math.hypot(post.x-x,post.y-y)-post.r-R)<1e-6);
    }
  }
  assert.equal(seen.size,4);
});

test('one real ball reaches the cap and reshuffles five; later launches keep all five',()=>{
  const options={...settings,layoutSeed:1400};
  const single=left=>({power:0,left,right:left});
  const firstFour=[...both,[870,886],[1162,1178],[1527,1543],[1746,1762],[2038,2054],[2257,2273],[2622,2638]];
  const five=[...firstFour,[2781,2797],[2802,2818],[3054,3070],[3075,3091],[3138,3154],[3159,3175],[3411,3427],[3432,3448]];
  const {events}=replay({launches:[single(five)]},options);
  assert.deepEqual(events.filter(e=>e.type==='heart').map(e=>e.step),[706,1183,1694,2644,3456]);
  assert.deepEqual(events.filter(e=>e.type==='bloom').map(e=>e.lampCount),[3,4,4,5,5]);
  // On the fourth goal the old rack is still live while the fifth
  // post rises. A real hit seven ticks later must not pass through it.
  assert.ok(events.some(e=>e.step===2651&&e.type==='bumper'&&e.i<4));
  const next=Array.from({length:66},(_,i)=>[156+26*i,172+26*i]);
  const result=replay({launches:[single(firstFour),single(next)],choices:['coil']},options);
  assert.deepEqual(result.events.filter(e=>e.type==='bloom'&&e.launch===2).map(e=>[e.step,e.lampCount]),[[859,5],[1813,5]]);
  assert.equal(result.events.filter(e=>e.type==='rail_exit').length,1);
});

test('each new lamp must light; only goals 2 and 4 add one, never move existing posts',()=>{
  const s=newRun(settings),{pillars}=createPhysics(settings);
  fire(s);
  for(const total of [3,4,4,5,5,5]){
    const {posts:before,layout}=pillars.state;
    assert.equal(lampCount(s),before.length);
    assert.deepEqual(applyHit(s,{type:'bumper',i:before.length}),[]);
    assert.equal(s.lit,0);
    for(const {i} of before){
      assert.equal(canHitHeart(s),false);
      const extras=applyHit(s,{type:'bumper',i});
      assert.deepEqual(extras.map(e=>e.type),i===before.length-1?['open']:[]);
      for(const e of extras)pillars.onEvent(e);
      assert.equal(pillars.state.posts,before);
      assert.equal(leafCount(s.lit),i+1);
    }
    assert.deepEqual(applyHit(s,{type:'heart'}),[]);
    tick(s,HEART.opening,'free');
    assert.equal(canHitHeart(s),true);
    const [goal]=applyHit(s,{type:'heart'});
    pillars.onEvent(goal);
    assert.equal(s.lit,0);
    assert.equal(lampCount(s),total);
    assert.equal(lampMask(s),(1<<total)-1);
    const adding=total>before.length;
    assert.equal(pillars.state.posts.length,adding?before.length:0);
    pillars.advance(1,{mode:'ready'});
    const {posts}=pillars.state;
    assert.deepEqual(posts.map(p=>p.i),Array.from({length:total},(_,i)=>i));
    if(adding){
      assert.equal(layout,pillars.state.layout);
      assert.deepEqual(posts.slice(0,-1),before);
    }else{
      assert.notEqual(layout,pillars.state.layout);
      for(const p of posts)assert.ok(!before.some(b=>b.x===p.x&&b.y===p.y));
    }
  }
  assert.equal(lampCount(newRun(settings)),3);
});

test('relay and full discharge address all four or five circuits, never only the first three',()=>{
  for(const [blooms,mask] of [[2,15],[4,31]]){
    const s=newRun(settings);
    s.blooms=blooms;s.modules.push('coil');fire(s);
    for(let i=0;i<3;i++)applyHit(s,{type:'bumper',i});
    assert.equal(s.opening,0);
    applyHit(s,{type:'active_flip'});
    applyHit(s,{type:'coil'});
    assert.equal(s.seed,'coil');
    const [relay]=applyHit(s,{type:'bumper',i:1});
    assert.equal(relay.lamps,8);
    assert.equal(s.lit,15);
    tick(s,1,'free');
    assert.equal(canHitHeart(s),mask===15);
    const charged=newRun(settings);
    charged.blooms=blooms;fire(charged);
    applyHit(charged,{type:'ramp'});
    const [pulse,open]=applyHit(charged,{type:'coil'});
    assert.equal(pulse.lamps,mask);
    assert.equal(open.type,'open');
    assert.equal(charged.lit,mask);
  }
});

test('only emerging posts wait for free-ball clearance; park, open and legacy modes never change racks',()=>{
  const p=createPhysics(settings);
  const {pillars}=p;
  for(const lampCount of [3,4]){
    pillars.onEvent({type:'bloom',heart:true,lampCount});
    const a=pillars.state.motion.to.at(-1);
    for(let n=0;n<90;n++)pillars.advance(STEP,{mode:'free',x:a.x+R+a.r-1,y:a.y});
    assert.equal(pillars.state.posts.length,lampCount===3?0:3);
    pillars.advance(STEP,{mode:'free',x:500,y:800});
    const before=pillars.state.posts;
    assert.equal(before.length,lampCount);
    p.park();
    pillars.onEvent({type:'open'});
    pillars.onEvent({type:'bloom'});
    assert.equal(pillars.state.posts,before);
  }
  for(const options of [{polish:true},{...settings,polish:false},{...settings,paired:true}]){
    assert.equal(createPhysics(options).state.pillars,undefined);
  }
  assert.deepEqual(createPhysics(settings).state.pillars.posts.map(({x,y,r})=>({x,y,r})),BUMPERS);
});

test('all four racks maintain open lanes, safe exits and rigid contact on tall screens',()=>{
  const {pillars}=createPhysics(settings);
  const seen=new Set();
  for(let n=0;n<50;n++){
    const before=pillars.state.layout;
    const count=Math.min(5,3+Math.floor((n+1)/2));
    pillars.onEvent({type:'bloom',heart:true,lampCount:count});
    pillars.advance(1,{mode:'ready'});
    const {layout,posts}=pillars.state;
    if(n!==1&&n!==3)assert.notEqual(layout,before);
    if(count<5||seen.has(layout))continue;
    seen.add(layout);
    for(const p of posts){
      for(const q of [...posts,SOCKETS.coil,HEART,RAMP]){
        if(p===q)continue;
        const gap=Math.hypot(p.x-q.x,p.y-q.y)-p.r-q.r;
        assert.ok(gap>2*R,'keep routes open between circuits');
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
