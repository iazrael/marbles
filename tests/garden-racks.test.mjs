import test from 'node:test';
import assert from 'node:assert/strict';
import { BUMPERS, HEART, R, RAMP, SOCKETS, STEP, W } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import { projectY } from '../src/render.js';
import { simulate } from '../scripts/replay-log.mjs';
import { replay } from '../scripts/replay.mjs';

const garden={polish:true,shifting:true,gardenRacks:true,openingFeed:true};
function checkGeometry(posts){
  for(const p of posts){
    for(const q of [...posts,SOCKETS.coil,HEART,RAMP]){
      if(p!==q)assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>p.r+q.r+2*R,'blocked lane '+JSON.stringify([p,q]));
    }
    for(const [x,y] of [[813,239],[733,250]])assert.ok(Math.hypot(p.x-x,p.y-y)>p.r+R,'blocked track exit');
    for(const [w,h] of [[320,446],[393,684],[430,748]]){
      const y=v=>projectY(v,w,h,true);
      for(const d of [p.r+R,-p.r-R])assert.ok(Math.abs((y(p.y+d)-y(p.y))*W/w-d)<1e-6,'warped contact');
    }
  }
}

test('staggered opening, two seeded strategies; grow in place and switch on each reshuffle',()=>{
  const families=new Set();
  for(const layoutSeed of [17,1400]){
    const {pillars}=createPhysics({...garden,layoutSeed});
    const opening=pillars.state.posts;
    assert.equal(opening.length,3);
    assert.ok(Math.max(...opening.map(p=>p.y))-Math.min(...opening.map(p=>p.y))>=190);
    checkGeometry(opening);
    for(const lampCount of [3,4,4,5,5,5]){
      const {posts:before,layout:prev}=pillars.state;
      pillars.onEvent({type:'bloom',heart:true,lampCount});
      pillars.advance(1,{mode:'ready'});
      const {posts,layout}=pillars.state;
      if(before===opening)families.add(layout);
      assert.equal(posts.length,lampCount);
      assert.deepEqual(posts.map(p=>p.i),posts.map((_,i)=>i));
      if(lampCount>before.length){
        assert.equal(layout,prev);
        assert.deepEqual(posts.slice(0,-1),before);
      }else assert.notEqual(layout,prev);
      checkGeometry(posts);
    }
  }
  assert.equal(families.size,2);
});

test('replay marker selects a staggered rack without migrating older recordings',()=>{
  const log={layoutSeed:17,practice:false,commands:[[0,'launch',1,1]],ticks:90,openingFeed:true};
  const rack=meta=>simulate(meta).events[0].posts;
  assert.deepEqual(rack(log),BUMPERS.map(({x,y,r},i)=>[i,x,y,r]));
  assert.deepEqual(rack({...log,gardenRacks:true}),createPhysics(garden).state.pillars.posts.map(({i,x,y,r})=>[i,x,y,r]));
  assert.notDeepEqual(rack(log),rack({...log,gardenRacks:true}));
});

test('unplayed opening always gives a paddle chance; a lone emergency leaf feeds right only',()=>{
  for(let n=0;n<=100;n++){
    const hits=[];
    const p=createPhysics({...garden,onImpact:(_,type,i,b,vx,vy,speed)=>{
      if(type==='launch_feed'||type==='flipper'&&speed>=120)hits.push({type,i});
    }});
    p.launch(n/100,{feed:true});
    for(let t=0;t<1400&&p.state.ball.mode!=='drained';t++)p.step(STEP,{});
    assert.ok(hits.some(e=>e.type==='flipper'),'power '+n);
    if(hits.some(e=>e.type==='launch_feed')){
      assert.equal(hits[0].type,'launch_feed');
      assert.equal(hits[1].i,1);
      assert.equal(hits.filter(e=>e.type==='launch_feed').length,1);
    }
  }
});

test('both tactics earn two lotuses with one-thumb input; only the first feeds left',()=>{
  for(const [layoutSeed,third,fourth,route] of [[17,498,789,'ramp'],[1400,527,847,'bumper']]){
    const taps=[225,361,third,fourth].map(t=>[t,t+18]);
    const sizes=[];
    const {events}=replay({launches:[{power:0,left:taps,right:taps}]},{...garden,layoutSeed,onStep({state:{pillars}}){
      if(!pillars.motion&&sizes.at(-1)!==pillars.posts)sizes.push(pillars.posts);
    }});
    const exits=events.filter(e=>e.type==='rail_exit');
    assert.equal(exits.length,1);
    assert.equal(exits[0].x,230);
    const after=events.filter(e=>e.step>exits[0].step&&['bumper','ramp'].includes(e.type));
    assert.equal(after[0].type,route);
    if(route==='ramp')assert.equal(after[1].i,2);
    else assert.deepEqual(after.slice(0,3).map(e=>e.i),[1,2,0]);
    assert.equal(events.filter(e=>e.type==='heart').length,2);
    assert.deepEqual(sizes.map(row=>row.length),[3,3,4]);
  }
});

test('right cradle cue still predicts the first scoring group throughout each band',()=>{
  for(const wait of [39,40,41,42,43,44,45,...Array.from({length:19},(_,i)=>83+i)]){
    const taps=[[0,500],[500+wait,518+wait]];
    let band;
    const {stats}=replay({launches:[{power:0,left:taps,right:taps}]},{...garden,aim:true,observe:true,onStep({step,hint}){
      if(step===499+wait)band=hint?.band;
    }});
    assert.equal(band,wait<50?'lamp':'ramp');
    assert.equal(stats.shots.at(-1).first,band==='lamp'?'bumper1':'ramp');
  }
});
