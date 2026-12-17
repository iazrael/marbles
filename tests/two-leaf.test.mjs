import test from 'node:test';
import assert from 'node:assert/strict';
import { createTwoLeaf } from '../src/two-leaf.js';
import { replay } from '../scripts/replay.mjs';

const bloom=[{type:'bloom',heart:true}];
const flip=i=>({type:'active_flip',i});
const bud=(i,x)=>({type:'bumper',i,post:{x}});
test('requires real shots, matches the physical blade, and ignores passive or bonus hits',()=>{
  const leaf=createTwoLeaf();
  leaf.observe({type:'ramp'},0,[],0);
  leaf.observe(bud(0,300),0,[],0);
  assert.equal(leaf.view(0).ramp,false);
  assert.equal(leaf.view(0).cross,false);
  leaf.observe(flip(0),0,[],1);
  leaf.observe(bud(0,300),0,[{type:'discharge',bonus:4}],1);
  leaf.observe(bud(2,730),0,[],1);
  assert.equal(leaf.view(1).cross,false,'same-side direct contact ends the shot');
  leaf.observe(flip(1),0,[],2);
  leaf.observe(bud(2,730),4,[],2);
  leaf.observe(bud(0,300),0,[],2);
  assert.equal(leaf.view(2).cross,true,'spent buds are not direct fresh contacts');
  assert.equal(leaf.view(2).visible,false);
  leaf.observe({type:'heart'},0,bloom,3);
  leaf.observe(flip(1),0,[],4);
  leaf.observe({type:'drain'},0,[],4);
  leaf.observe({type:'ramp'},0,[],5);
  assert.equal(leaf.view(5).ramp,false,'drain cancels the shot but not earned leaves');
  leaf.observe(flip(1),0,[],5);
  leaf.observe({type:'ramp'},0,[],5);
  assert.equal(leaf.view(5,true).visible,false);
  assert.equal(leaf.view(5).dew,true);
  leaf.observe({type:'heart'},0,[],6);
  assert.equal(leaf.view(6).dew,true,'invalid heart contact cannot discharge dew');
  leaf.observe({type:'heart'},0,bloom,7);
  assert.equal(leaf.view(7).splash,0);
  leaf.observe({type:'heart'},0,bloom,9);
  assert.equal(leaf.view(9).splash,2);
  assert.equal(leaf.view(9).dew,false);
});

test('ordinary inputs earn both leaves, then splash without altering any physics or score',()=>{
  const leaf=createTwoLeaf(),timeline=[];
  const holds=[106,228,364,497,1005,1121,1361,1517,1728,1983].map(t=>[t,t+18]);
  const plan={launches:[{power:1,left:holds,right:holds}]};
  const options={polish:true,shifting:true,gardenRacks:true,openingFeed:true,layoutSeed:17};
  const enabled=replay(plan,{...options,onScore(e,lit,extras,n){
    const b=leaf.view(n/120);
    leaf.observe(e,lit,extras,n/120);
    const a=leaf.view(n/120);
    if(b.visible!==a.visible||b.cross!==a.cross||b.dew!==a.dew)timeline.push([n,e.type,a.visible,a.ramp,a.cross,a.dew,a.splash]);
  }});
  assert.deepEqual(enabled,replay(plan,options));
  assert.deepEqual(timeline,[
    [143,'bumper',false,false,true,false,null],
    [248,'heart',true,false,true,false,null],
    [1139,'ramp',true,true,true,true,null],
    [1383,'heart',true,true,true,false,0]
  ]);
  assert.equal(enabled.game.score,50500);
});
