import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../scripts/replay.mjs';
import {createPhysics} from '../src/physics.js';
import {applyHit,fire,newRun} from '../src/rules.js';
import {STEP,R} from '../src/contract.js';

const settings={polish:true,shifting:true,layoutSeed:1400};

test('revisiting the first bud restores full kick without another flower or another progress point',()=>{
  const contacts=[];
  const {game}=replay({launches:[{power:0}]},{...settings,
    onStep:({step,state:{ball},contacts:events})=>{
      for(const e of events)if(e.type==='bumper'){
        const dx=e.x-e.post.x,dy=e.y-e.post.y;
        contacts.push([step,e.i,!!e.spent,Math.round((ball.vx*dx+ball.vy*dy)/Math.hypot(dx,dy))]);
      }
    }});
  assert.deepEqual(contacts,[[80,2,false,949],[123,2,true,766]]);
  assert.equal(game.lit,4);
  assert.equal(game.bestLit,1);
});

test('normal collisions on every shifting socket break only that bud, even at four and five',()=>{
  for(const layoutSeed of [17,500,800,1400]){
    const p=createPhysics({...settings,layoutSeed});
    for(const count of [3,4,4,5]){
      p.pillars.onEvent({type:'bloom',heart:true,lampCount:count});
      p.pillars.advance(1,{mode:'ready'});
      const {posts}=p.state.pillars;
      for(const post of posts){
        const s=newRun(settings);
        s.blooms=(count-3)*2;fire(s);
        for(const spent of [false,true]){
          p.park();
          Object.assign(p.state.ball,{mode:'free',x:post.x,y:post.y+post.r+R+4,vx:0,vy:-900});
          const hits=p.step(STEP,{lit:s.lit});
          assert.equal(hits.length,1);
          const [e]=hits;
          assert.equal(!!e.spent,spent);
          assert.equal(e.post,post);
          assert.ok(p.state.ball.vy>1000);
          assert.deepEqual(applyHit(s,e,posts),[]);
          assert.equal(s.lit,1<<post.i);
        }
      }
    }
  }
});

test('ramp, pod and vine powers survive bare calyxes and relay only to the nearest live bud',()=>{
  for(const total of [4,5])for(const source of ['ramp','coil','vine']){
    const s=newRun(settings),p=createPhysics(settings);
    s.blooms=2*(total-3);s.modules=['coil','vine'];fire(s);
    for(const count of [3,4,4,5].slice(0,s.blooms)){
      p.pillars.onEvent({type:'bloom',heart:true,lampCount:count});
      p.pillars.advance(1,{mode:'ready'});
    }
    const {posts}=p.state.pillars;
    const hit=(type,i)=>applyHit(s,{type,i},posts);
    const spent=total===4?2:1;
    hit('bumper',spent);
    if(source==='ramp')hit('ramp');
    else if(source==='coil'){hit('active_flip');hit('coil');}
    else{s.shield=true;hit('vine');hit('active_flip');}
    assert.deepEqual(hit('bumper',spent),[]);
    assert.equal(s.lit,1<<spent);
    assert.equal(s.discharges,0);
    assert.equal(s.seed,source==='ramp'?null:source);
    assert.equal(s.charged,source==='ramp');
    const i=total-1,p0=posts[i];
    const closest=posts.filter(p=>p.i!==i&&p.i!==spent).sort((a,b)=>Math.hypot(a.x-p0.x,a.y-p0.y)-Math.hypot(b.x-p0.x,b.y-p0.y))[0];
    const [relay]=hit('bumper',i);
    assert.equal(relay.contact,i);
    assert.equal(relay.bonus,1<<closest.i);
    assert.equal(relay.lamps,(1<<i)|relay.bonus);
    assert.equal(s.lit,(1<<spent)|relay.lamps);
    assert.equal(s.seed,null);
    assert.equal(s.charged,false);
  }
});
