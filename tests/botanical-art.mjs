import test from 'node:test';
import assert from 'node:assert/strict';
import { stormVine } from '../src/storm-vine.js';
import { nightLily } from '../src/iris.js';
import { createGarden } from '../src/pillar-art.js';
import { HEART } from '../src/contract.js';

function recorder(){
  const ops=[];
  const c=new Proxy({},{
    get(target,k){return target[k]??((...args)=>ops.push([k,...args]));}
  });
  return {c,ops};
}
const images={bud:'bud',blossom:'flower','heart-bloom':'water','heart-bud':'leaf'};
const frame={time:3.25,phase:'playing',reducedMotion:false,heartOpen:0};
const noLight=()=>{};

test('pond bed stays fixed; cover and local ripples distinguish closed and open',()=>{
  const draw=f=>{
    const {c,ops}=recorder();
    nightLily(c,y=>y,noLight,images,f,99);
    assert.deepEqual(ops.find(x=>x[0]==='translate'),['translate',HEART.x,HEART.y]);
    return ops;
  };
  const closed=draw(frame), open=draw({...frame,heartOpen:1});
  const painted=ops=>ops.filter(x=>x[0]==='drawImage');
  assert.deepEqual(painted(closed).map(x=>x[1]),['water','leaf']);
  assert.deepEqual(painted(open),painted(closed).slice(0,1));
  assert.equal(closed.filter(x=>x[0]==='arc').length,0);
  const rings=open.filter(x=>x[0]==='arc');
  assert.ok(rings.length>0&&rings.every(x=>x[3]<=1.06*HEART.r));
  const still=draw({...frame,heartOpen:1,reducedMotion:true});
  assert.ok(still.some(x=>x[0]==='arc'));
});

test('plants use their bumper anchors and shape states rather than base rings',()=>{
  const {c,ops}=recorder();
  const garden=createGarden(c,y=>y+10,noLight,images);
  const pillars={posts:[{i:0,x:122,y:270,r:53},{i:1,x:256,y:380,r:53}]};
  garden.draw({...frame,pillars,lit:2,reducedMotion:true},[-100,-100]);
  assert.deepEqual(ops.filter(x=>x[0]==='translate'&&x[1]>0),[
    ['translate',122,280],['translate',256,390]
  ]);
  assert.deepEqual(ops.filter(x=>x[0]==='drawImage').map(x=>x[1]),['bud','flower']);
  assert.equal(ops.filter(x=>x[0]==='ellipse').length,0);
});

test('flower cups, spreads and fades only inside the successful capture cue',()=>{
  const art=(age,patch={})=>{
    const {c,ops}=recorder();
    nightLily(c,y=>y,noLight,{...images,'water-lily':'full','water-lily-bud':'cup'},{...frame,...patch},age);
    return ops.filter(x=>x[0]==='drawImage').map(x=>x[1]);
  };
  assert.deepEqual(art(-1,{heartOpen:1}),['water']);
  assert.deepEqual(art(.09),['water','cup']);
  assert.deepEqual(art(.2),['water','cup','full']);
  assert.deepEqual(art(.42),['water','full']);
  assert.deepEqual(art(.05,{reducedMotion:true}),['water','full']);
  assert.deepEqual(art(1.1),['water','leaf']);
});

test('vine has local arc only while discharging, static feedback in reduced motion',()=>{
  const arc=(age,flags={})=>{
    const {c,ops}=recorder();
    stormVine(c,noLight,'vine',{retract:0,age,...flags});
    assert.equal(ops.filter(x=>x[0]==='drawImage').length,1);
    return ops.filter(x=>x[0]==='lineTo');
  };
  assert.equal(arc(-1,{charged:true}).length,0);
  assert.equal(arc(-1,{seed:true}).length,0);
  assert.ok(arc(.1).length>1);
  assert.equal(arc(.24).length,0);
  assert.equal(arc(.08,{reduced:true}).length,0);
});
