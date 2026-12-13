import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKinetics } from '../src/kinetics.js';
import { BUMPERS,SOCKETS } from '../src/contract.js';

function recorder(){
  let depth=0, ink=[];
  const c=new Proxy({save(){depth++},restore(){depth--}},{
    get(target,key){return target[key]??((...a)=>{ink.push([key,...a]);});}
  });
  const k=createKinetics(c,y=>y+40,(...a)=>ink.push(['glow',...a]),[[20,250],[80,200],[100,170],[200,130]]);
  function draw(t,reduced=false){
    ink=[];k.draw(t,reduced);assert.equal(depth,0);
    for(const [, ...args] of ink){
      for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value));
    }
    return ink;
  }
  return {add:k.add,draw,reset:k.reset};
}
test('discharge reaches precisely the new lamp, in tall-screen coordinates',()=>{
  const k=recorder();
  k.add({type:'discharge',...SOCKETS.coil,lamps:0b100},0);
  const used=k.draw(.14).filter(([cmd])=>cmd==='ellipse');
  const {x,y}=BUMPERS[2];
  assert.equal(used.length,1);
  assert.deepEqual(used[0].slice(1,3),[x,y+40]);
  assert.deepEqual(k.draw(.7),[]);
});
test('charge climbs the track; bloom expands; reduced motion and restart clear cues',()=>{
  const k=recorder();
  k.add({type:'ramp',x:20,y:250},0);
  const headAt=t=>Math.max(...k.draw(t).filter(([op])=>op==='glow').map(([, , x])=>x));
  assert.ok(headAt(.08)<headAt(.72));
  k.add({type:'bloom',x:543,y:515},1);
  assert.ok(k.draw(1.71).filter(([cmd])=>cmd==='quadraticCurveTo').length>=20);
  assert.deepEqual(k.draw(1.72,true),[]);
  assert.deepEqual(k.draw(1.73),[]);
  k.add({type:'flipper',x:211,y:1070},2);
  k.reset();
  assert.deepEqual(k.draw(2.09),[]);
});
test('crowded contact frames are capped without dropping an ongoing bloom',()=>{
  const k=recorder();
  k.add({type:'bloom',x:543,y:515},0);
  for(let i=0;i<500;i++)k.add({type:'bumper',i:0,x:450,y:256},.4);
  const strokes=k.draw(.5);
  assert.ok(strokes.some(([cmd])=>cmd==='quadraticCurveTo'));
  assert.ok(strokes.length<1200);
});
