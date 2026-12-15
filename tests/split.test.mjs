import test from 'node:test';
import assert from 'node:assert/strict';
import {createSplit} from '../prototype/attempt.js';

function attempt(intervals,limit=1500){
  const a=createSplit(),log=[];
  for(let k=0;k<limit&&a.phase==='playing';k++){
    const on=side=>intervals.some(([at,end,which='left'])=>k>=at&&k<end&&(side===which||which==='both'));
    for(const e of a.step({left:on('left'),right:on('right')}))log.push({...e,k});
    for(const b of [a.ball,a.dew])assert.ok(Number.isFinite(b.x+b.y+b.vx+b.vy));
  }
  return {a,log};
}

test('a real launch lights #3 but cannot split either lamp on its own',()=>{
  const {a,log}=attempt([]);
  assert.equal(a.phase,'over');
  assert.equal(log.find(e=>e.type==='crack').k,77);
  assert.equal(a.side,null);assert.equal(a.hearts,0);
});
test('one full left stroke chooses the split by timing; no hidden third route or repeat',()=>{
  for(const [i,l,r] of [[0,251,272],[2,275,284]])for(let t=l;t<=r;t++){
    const {a,log}=attempt([[t,t+13]]);
    const glass=log.filter(e=>e.type==='split');
    assert.deepEqual(glass.map(e=>e.i),[i]);
    assert.equal(a.side,i);
    assert.ok(glass[0].k>t);
    assert.equal(a.hearts,0,'neither ball inherits the breaking stroke');
  }
});

const pairInputs=t=>[[t,t+13],[330,900],[330,960,'right'],[980,993],[1016,1029,'right']];
test('left and right release a real, steerable second ball; both can win from shared controls',()=>{
  for(const [t,side,first] of [[267,0,1],[279,2,0]]){
    const {a,log}=attempt(pairInputs(t));
    assert.equal(a.side,side);assert.equal(a.result,'pair');
    const hearts=log.filter(e=>e.type==='heart');
    assert.deepEqual(hearts.map(e=>[e.id,e.k]),[[first,1003],[1-first,1083]]);
    for(const {k,id} of hearts)assert.ok(log.some(e=>e.id===id&&e.type==='active_flip'&&e.k>a.splitAt&&e.k<k));
    assert.equal([a.ball,a.dew][first].mode,'return');
    const single=attempt([[t,t+13,'both'],[330,900,'both'],[974,987,'both']]);
    assert.equal(single.a.result,'pair');
    assert.deepEqual(single.log.filter(e=>e.type==='heart').map(e=>e.k),[995,1031]);
  }
});
test('both survivors can still earn a solo bloom after their partner drains',()=>{
  for(const t of [267,279])for(const side of ['left','right']){
    const {a,log}=attempt(pairInputs(t).filter(([start,,bat='left'])=>start===t||bat===side));
    assert.equal(a.result,'solo');
    const drain=log.find(e=>e.type==='drain'),heart=log.find(e=>e.type==='heart');
    assert.equal(drain.id,1-heart.id);assert.ok(drain.k<heart.k);
    assert.equal(a.hearts,1<<heart.id);
    const snapshot=JSON.stringify(a);
    assert.deepEqual(a.step({left:true,right:true}),[]);
    assert.equal(JSON.stringify(a),snapshot);
  }
});
test('two free balls cannot merge in the same cradle',()=>{
  for(const t of [259,284]){
    const {a}=attempt([[t,t+13],[330,900,'both']],890);
    assert.equal(a.ball.mode,'free');assert.equal(a.dew.mode,'free');
    const d=Math.hypot(a.ball.x-a.dew.x,a.ball.y-a.dew.y);
    assert.ok(d>47.99&&d<49);
  }
});
test('no second heart after an earlier drain in the same 120 Hz step',()=>{
  // Create the rare boundary case by moving the first returning ball
  // to the drain; the second has earned its own shot by real input.
  for(const [distance,expect] of [[1,'pair'],[4,'solo']]){
    const {a}=attempt(pairInputs(267),1070);
    assert.equal(a.hearts,2);
    Object.assign(a.dew,{mode:'free',x:524,y:1289,vx:0,vy:900});
    Object.assign(a.ball,{mode:'free',x:520,y:748+distance,vx:0,vy:-900});
    a.step();
    assert.equal(a.result,expect);
  }
});
