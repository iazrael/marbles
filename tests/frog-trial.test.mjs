import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import { makeFrogChase } from '../src/frog-chase.js';
test('frog only leaves a perch after a real, occupied hit, never lands around the ball',()=>{
  const f=makeFrogChase();
  assert.equal(f.hit(2),false); assert.equal(f.hit(0),true); assert.equal(f.hit(1),false);
  f.advance(.4,{mode:'free',x:391,y:555});assert.equal(f.state.posts.length,0);
  f.advance(.01,{mode:'free',x:90,y:200});assert.equal(f.state.posts[0].i,1);
});
test('a natural mid-power launch can chase all three banks before a drain',()=>{
 const p=createPhysics({polish:true,shifting:true,gardenRacks:true,frogTrial:true,layoutSeed:17});
 p.launch(.35,{feed:true});const contacts=[];
 for(let i=0;i<260;i++)for(const e of p.step(STEP,{left:false,right:false,modules:[]})){
  if(e.type==='bumper'&&p.pillars.hit(e.i))contacts.push(e.i);
 }
 assert.deepEqual(contacts,[0,1,2]);assert.ok(p.state.pillars.splash>0);
});
