import test from 'node:test';
import assert from 'node:assert/strict';
import {simulate} from '../scripts/match-h-sim.mjs';
import {newRun,fire,applyHit} from '../src/rules.js';
test('same feed, same 10-tick left tap: continuous left and right windows at 120Hz',()=>{
 for(const [from,to,route] of [[186,215,'left'],[240,253,'right']]){
  assert.ok((to-from)/120>=.1);
  for(let t=from;t<=to;t++){const r=simulate([[t,'left']],400,{stop:true});assert.equal(r.s.route,route,'tick '+t);}
 }
 const idle=simulate([],1600);assert.equal(idle.s.phase,'over');assert.equal(idle.s.blooms,0);assert.equal(idle.s.number,3);
});
test('three physical lotus hits win one continuous match; right direct is not a precision badge',()=>{
 let r=simulate([[200,'left'],[309,'left'],[503,'right'],[611,'left'],[725,'right'],[858,'left']]);assert.equal(r.s.blooms,3);assert.equal(r.s.phase,'over');assert.equal(r.s.number,1);
 r=simulate([[245,'left'],[307,'left']],340);assert.equal(r.s.routesWon,2);assert.equal(r.s.precise,0);
 r=simulate([[240,'left'],[408,'right']],450);assert.equal(r.s.precise,1);assert.ok(r.marks.some(k=>k[1]==='creek_enter'));
});
test('root token survives miss/drain; new swing, creek and white lotus are distinct',()=>{
 const s=newRun({matchH:true,flowerRoutes:true,polish:true,shifting:true});fire(s);let hit=(type,rest={})=>applyHit(s,{type,...rest});
 const left=()=>{hit('active_flip');return hit('first_contact',{kind:'bumper',i:0});};
 hit('active_flip');hit('first_contact',{kind:'wall'});hit('first_contact',{kind:'bumper',i:2});assert.equal(s.route,null);
 assert.equal(left().at(-1).type,'root_return');hit('heart');assert.equal(s.blooms,0);hit('drain');fire(s);assert.equal(s.rootUsed,true);assert.equal(left().some(e=>e.type==='root_return'),false);
 hit('arrival');hit('active_flip');hit('arrival');assert.equal(s.route,null);hit('active_flip');hit('first_contact',{kind:'bumper',i:2});hit('arrival');hit('active_flip');hit('creek_enter');hit('heart');hit('heart');assert.equal(s.precise,1);assert.equal(s.blooms,1);assert.equal(s.rootUsed,false);
});
