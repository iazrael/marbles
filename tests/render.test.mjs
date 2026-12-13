import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRenderer, projectY } from '../src/render.js';
import { W,H,FLIPPERS,BUMPERS,SOCKETS,LAUNCH,R } from '../src/contract.js';

// No native packages in the shipped project. These checks exercise draw calls
// and real asset metadata, not browser rasterization or visual quality.
function metadata(uri) {
  const data=readFileSync(uri);
  assert.equal(data.toString('ascii',8,12),'WEBP');
  assert.equal(data.readUInt32LE(4)+8,data.length);
  if(data.toString('ascii',12,16)==='VP8X'){
    return {width:data.readUIntLE(24,3)+1,height:data.readUIntLE(27,3)+1,alpha:!!(data[20]&16)};
  }
  assert.equal(data.toString('ascii',12,16),'VP8 ');
  return {width:data.readUInt16LE(26),height:data.readUInt16LE(28),alpha:false};
}

test('Table is registered to physical coordinates; all add-on art retains an alpha channel',()=>{
  const inspect=id=>metadata(new URL('../assets/'+id+'.webp',import.meta.url));
  assert.deepEqual(inspect('conservatory'),{width:W,height:H,alpha:false});
  for(const id of Object.keys(SOCKETS)) assert.equal(inspect(id).alpha,true,id);
  assert.equal(inspect('chrome').width,inspect('chrome').height);
});

test('Tall layouts extend fairways without distorting targets and moving flippers',()=>{
  for(const [w,h] of [[320,446],[393,684],[430,748],[660,880],[W,H]]){
    const y=v=>projectY(v,w,h);
    assert.equal(y(0),0);
    assert.ok(Math.abs(y(H)-h)<1e-7);
    for(let i=1;i<=H;i++)assert.ok(y(i)>y(i-1));
    for(const target of [...BUMPERS,SOCKETS.coil]){
      const reach=target.r+R;
      for(let a=0;a<360;a+=5){
        const angle=a*Math.PI/180;
        const dx=reach*Math.cos(angle);
        const dy=(y(target.y+reach*Math.sin(angle))-y(target.y))*W/w;
        assert.ok(Math.abs(Math.hypot(dx,dy)-reach)<1e-7,
          'Ball must visibly touch the target when physics registers a hit');
      }
    }
    for(const {x,rest,up,len,y:base} of FLIPPERS){
      for(const a of [rest,up]){
        const dy=len*Math.sin(a);
        assert.ok(Math.abs(y(base+dy)-y(base)-dy*w/W)<1e-7);
        assert.ok(x+len*Math.cos(a)>0 && x+len*Math.cos(a)<W);
      }
    }
  }
});

function canvas(){
  const art=[];
  let depth=0;
  const ctx=new Proxy({
    globalAlpha:1,
    save(){depth++;},restore(){assert.ok(depth>0);depth--;},
    drawImage(image,...args){
      assert.ok(args.every(Number.isFinite));
      if(image.name)art.push([image.name,...args]);
    }
  },{get(target,key){
    if(key in target)return target[key];
    return (...args)=>{
      for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a),String(key));
      if(key.endsWith('Gradient'))return {addColorStop(){}};
    };
  }});
  return {width:0,height:0,getContext:()=>ctx,art,get depth(){return depth;}};
}

test('Renderer follows live physics: one round ball, then drain, growth and restart without ghost sprites',async()=>{
  globalThis.Image=class {
    set src(path){
      const url=new URL(path);
      Object.assign(this,metadata(url));
      this.name=url.pathname.split('/').pop().split('.')[0];
      this.onload();
    }
  };
  globalThis.document={createElement:canvas};
  globalThis.window={devicePixelRatio:2};
  const surface=canvas();
  const renderer=await createRenderer(surface);
  renderer.resize(393,684,3);
  const state={time:0,dt:1/60,phase:'ready',modules:[],shield:false,lit:0,
    angles:FLIPPERS.map(b=>b.rest),power:0,ball:{...LAUNCH,mode:'ready',vx:0,vy:0}};
  const frame=(...events)=>{
    surface.art.length=0;
    renderer.render(state,events);
    assert.equal(surface.depth,0);
    return surface.art.map(([name])=>name);
  };
  assert.deepEqual(frame(),['chrome']);
  const [,left,top,w,h]=surface.art[0];
  assert.equal(w,h);
  assert.equal(left+w/2,LAUNCH.x);
  assert.ok(Math.abs(top+h/2-projectY(LAUNCH.y,W,684*W/393))<1e-7);
  assert.ok(Math.abs(w/2-R)<=1);

  Object.assign(state,{phase:'playing',modules:['coil','magnet','vine'],shield:true,lit:7,charged:true});
  Object.assign(state.ball,{mode:'free',x:340,y:470,vx:270,vy:-810});
  frame({type:'grow',module:'coil',...SOCKETS.coil},{type:'bloom',...BUMPERS[0]},
    {type:'discharge',...SOCKETS.coil},{type:'bumper',i:0,...BUMPERS[0]});
  state.time=.25;
  assert.deepEqual(frame(),['coil','magnet','vine','chrome']);
  state.shield=false;state.reducedMotion=true;
  assert.deepEqual(frame({type:'vine',...SOCKETS.vine}),['coil','magnet','chrome']);
  state.ball.mode='drained';assert.deepEqual(frame(),['coil','magnet']);
  state.modules=[];state.time=0;state.lit=0;state.ball.mode='ready';
  assert.deepEqual(frame({type:'reset'}),['chrome']);
});
