import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrace, createJournal } from '../src/game-log.js';
import { simulate, verifyLog } from '../scripts/replay-log.mjs';
import { createPhysics } from '../src/physics.js';
import { STEP } from '../src/contract.js';

const parse=value=>JSON.parse(JSON.stringify(value));

test('per-impulse directions are taken inside the substep and tracing does not affect physics',()=>{
  const trace=createTrace({practice:false}), options={polish:true,shifting:true,layoutSeed:1400};
  const recorded=createPhysics({...options,onImpact:trace.impact}),clean=createPhysics(options);
  trace.action('launch',0,1);
  recorded.launch(0);clean.launch(0);
  const input={left:false,right:false,power:0};
  for(let n=0;n<118;n++){
    trace.begin(input,recorded.state);
    assert.deepEqual(recorded.step(STEP,input),clean.step(STEP,input));
    assert.deepEqual(recorded.state,clean.state);
  }
  const hit=trace.snapshot('playing').hits.find(h=>h.type==='bumper');
  assert.equal(hit.i,2);
  assert.ok(hit.sub>=0&&hit.sub<3);
  const post=recorded.state.pillars.posts[hit.i];
  const normal=([vx,vy])=>(hit.x-post.x)*vx+(hit.y-post.y)*vy;
  assert.ok(normal(hit.in)<0&&normal(hit.out)>0);
  assert.ok(Math.abs(hit.out[2]-Math.atan2(hit.out[1],hit.out[0])*180/Math.PI)<.01);
});

test('input edges, pre-launch power, pause and mode changes replay; any changed strike is reported',()=>{
  const input={practice:false,layoutSeed:1400,ticks:150,
    commands:[[0,'input',1,.123456789],[2,'launch',0,1],[2,'input',0,0],
      [40,'pause'],[40,'hand',true],[40,'resume'],[50,'input',3,0],[54,'release'],[54,'input',0,0]]};
  const actual={...simulate(input),...input,status:'paused',build:'a'};
  assert.ok(verifyLog(actual,'a').hits>0);
  assert.throws(()=>verifyLog(actual,'b'),/Build mismatch/);
  assert.ok(verifyLog(actual,'b',{allowDifferentBuild:true}).differentBuild);
  const changed=structuredClone(actual);
  changed.hits[0].out[0]+=12;
  assert.throws(()=>verifyLog(changed,'a'),new RegExp('Divergence at tick '+actual.hits[0].t));
  assert.throws(()=>simulate({...input,ticks:1e12}),/oversized/);
  assert.throws(()=>simulate({...input,commands:[[1,'launch',1.1,1]]}),/Invalid action/);
});

test('rolling journal survives reload, bounds retries and ignores failed/corrupt storage',()=>{
  const data=new Map([['wild.pinball.best.heart','12345']]);
  const storage={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k),
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const journal=createJournal(()=>storage);
  const play=(name,practice=false)=>{
    const trace=createTrace({id:name+(practice?'-p':'-g'),practice});
    if(!practice)trace.action('launch',0,1);
    journal.save(trace,'paused');
    return trace;
  };
  for(let i=10;i<17;i++)play(i);
  for(let i=17;i<20;i++)play(i,true);
  const ids=()=>createJournal(()=>storage).exportLog().runs.map(r=>r.id);
  assert.deepEqual(ids(),['19-p','16-g','15-g','14-g','13-g']);
  assert.equal(data.size,6);
  data.set('wild.pinball.log.v1.17-p','corrupt');
  assert.equal(ids().length,5);
  assert.equal(data.get('wild.pinball.best.heart'),'12345');
  const disabled=createJournal(()=>{throw Error('denied');});
  disabled.save(play(20),'paused');
  assert.equal(parse(disabled.exportLog()).runs[0].id,'20-g');
});

test('excessive runs preserve latest hits and explicitly reject missing replay inputs',()=>{
  const trace=createTrace({practice:false});
  trace.action('launch',0,1);
  for(let t=0;t<5000;t++){
    trace.begin({left:t%2===0,right:false,power:0});
    trace.impact(2,'wall',0,{x:t,y:0,vx:100,vy:0},-100,0,100);
    trace.event({type:'wall',x:t,y:0});
  }
  const log=trace.snapshot('paused');
  assert.deepEqual(log.dropped,{commands:905,hits:3976,events:4488});
  assert.equal(log.hits.length,1024);
  assert.equal(log.hits.at(-1).t,4999);
  assert.equal(log.events[0].t,4488);
  assert.throws(()=>simulate(log),/Truncated inputs/);
});
