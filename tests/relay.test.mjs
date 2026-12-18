import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPhysics} from '../src/physics.js';
import {STEP} from '../src/contract.js';

function attempt(left,right){
 const p=createPhysics({polish:true,shifting:true,relay:true,layoutSeed:17});
 p.releaseAt(298,936,0,310);
 let phase='left', exit=-1, placed=null;
 const order=[];
 for(let t=0;t<480;t++){
  const j=t-exit;
  const e=p.step(STEP,{left:t>=left&&t<left+10,right:exit>=0&&j>=right&&j<right+10,heart:phase==='right',relayAim:phase==='left'?left>=13&&left<=51:right>=11&&right<=36});
  for(const flip of p.flips)if(order.at(-1)!=='flip'+flip.i)order.push('flip'+flip.i);
  if(e.some(x=>x.type==='ramp')){phase='ramp';order.push('ramp');}
  if(phase==='ramp'&&p.state.ball.mode==='free'){phase='right';exit=t;placed={...p.state.ball};}
  if(e.some(x=>x.type==='heart')){order.push('heart');break;}
 }
 return {order,placed};
}

test('two live flipper contact windows can reach the ramp and then the lotus',()=>{
 for(let shot=15;shot<=30;shot++){
  const {order,placed}=attempt(shot,shot);
  assert.deepEqual(order.filter((x,i)=>i===0||x!==order[i-1]),['flip0','ramp','flip1','heart']);
  assert.ok(Math.abs(placed.x-752)<1);
  assert.ok(placed.vy>0);
 }
});

test('neither waiting nor a completed first shot awards the lotus',()=>{
 for(const [first,second] of [[Infinity,Infinity],[25,Infinity],[0,22],[70,22],[25,0],[25,67]]){
  assert.ok(!attempt(first,second).order.includes('heart'),[first,second].join(','));
 }
});
