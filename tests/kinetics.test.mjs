import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boltTrace, revealTrace, coilCorona, coilPin, coilWidth } from '../src/electric.js';
import { createKinetics } from '../src/kinetics.js';
import { iris } from '../src/iris.js';
import { BUMPERS,SOCKETS,HEART } from '../src/contract.js';

function recorder(terminal){
  let depth=0, ink=[];
  const c=new Proxy({save(){depth++},restore(){depth--}},{
    get(target,key){return target[key]??((...a)=>{ink.push([key,...a]);});}
  });
  const k=createKinetics(c,y=>y+40,(...a)=>ink.push(['glow',...a]),[[20,250],[80,200],[100,170],[200,130]],terminal);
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

test('coil discharges from its metal crown, with a stable spine and one fork',()=>{
  const terminal=[801,320], k=recorder(()=>terminal);
  k.add({type:'discharge',...SOCKETS.coil,source:'coil',lamps:0b100},0);
  const strokes=t=>k.draw(t).filter(([op])=>op==='moveTo'||op==='lineTo');
  const stable=strokes(.14);
  assert.deepEqual(stable[0],['moveTo',...terminal]);
  assert.ok(stable.some(([op,x,y])=>op==='lineTo'&&x===BUMPERS[2].x&&y===BUMPERS[2].y+40));
  assert.deepEqual(stable,strokes(.19),'a decaying pulse should not wiggle');
  assert.equal(stable.filter(([op])=>op==='moveTo').length,2);
});
test('filament head traces fixed segments; resting corona touches both metal pins',()=>{
  const start=[0,0],target=[10,0], traced=boltTrace(start,target,[[.5,3]]);
  assert.deepEqual(revealTrace(traced,.5),[start,[5,3]]);
  assert.deepEqual(revealTrace(traced,1),traced);
  const points=[];
  const c={save(){},restore(){},beginPath(){},stroke(){},moveTo(...a){points.push(a);},lineTo(...a){points.push(a);}};
  const height=coilWidth*456/370;
  coilCorona(c,()=>{},coilWidth,height,.19,false);
  assert.deepEqual(points[0],coilPin('upper',coilWidth,height));
  assert.deepEqual(points.at(-1),coilPin('lower',coilWidth,height));
  const len=points.length;
  coilCorona(c,()=>{},coilWidth,height,1,false);
  assert.equal(points.length,len,'resting arc leaves quiet gaps');
});

test('heart, vine and magnet cues have finite paths, bounded lifetime and reduced-motion fallback',()=>{
  for(const type of ['open','vine','magnet','pull']){
    const k=recorder();
    k.add({type,x:532,y:1199},0);
    assert.ok(k.draw(.11).length>0,type);
    assert.deepEqual(k.draw(.61),[]);
    k.add({type,x:532,y:1199},1);
    assert.deepEqual(k.draw(1.12,true),[]);
    assert.deepEqual(k.draw(1.14),[]);
  }
});

test('open iris contracts concentric rings; reduced motion holds a static border',()=>{
  function rings(time,{reducedMotion=false,heartOpen=1,phase='playing'}={}){
    const radii=[], arc=(_x,_y,r)=>{if(r>HEART.r+12)radii.push(r);};
    const grad=()=>({addColorStop(){}});
    const c=new Proxy({arc,createLinearGradient:grad,createRadialGradient:grad},{
      get(target,key){return target[key]??(()=>{});}
    });
    iris(c,y=>y,()=>{},{time,heartOpen,reducedMotion,phase,lit:7},-1);
    return radii;
  }
  const a=rings(.15),b=rings(.35);
  assert.ok(a.length>=2);
  assert.equal(b.length,a.length);
  assert.ok(b.every((r,i)=>r<a[i]));
  assert.deepEqual(rings(.15,{heartOpen:.83}),[]);
  assert.deepEqual(rings(.15,{phase:'paused'}),[]);
  assert.deepEqual(rings(.15,{reducedMotion:true}),rings(.35,{reducedMotion:true}));
  assert.ok(rings(.15,{reducedMotion:true}).length>0);
});

test('coil seed arcs from the crown to the actual strike; vine never flashes the coil',()=>{
  const terminal=[807,426], k=recorder(()=>terminal);
  for(const source of ['coil','vine']){
    k.add({type:'seed',source,x:695,y:557},0);
    const strokes=k.draw(.12);
    const lines=strokes.filter(([op])=>op==='moveTo'||op==='lineTo');
    if(source==='coil'){
      assert.deepEqual(lines[0],['moveTo',...terminal]);
      assert.deepEqual(lines.at(-1),['lineTo',695,597]);
    }else assert.equal(lines.length,0);
    assert.deepEqual(k.draw(.35),[]);
  }
});
