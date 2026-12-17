import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRenderer, projectY } from '../src/render.js';
import { pollenArt } from '../src/pollen.js';
import { gardenArt } from '../src/pillar-art.js';
import { createLastShot, practiceGardenFrame } from '../src/last-shot.js';
import { createPillars } from '../src/pillars.js';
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
  if(data.toString('ascii',12,16)==='VP8L'){
    assert.equal(data[20],0x2f);
    const bits=data.readUInt32LE(21);
    return {width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1,alpha:!!(bits&0x10000000)};
  }
  assert.equal(data.toString('ascii',12,16),'VP8 ');
  return {width:data.readUInt16LE(26),height:data.readUInt16LE(28),alpha:false};
}

test('Table is registered to physical coordinates; all add-on art retains an alpha channel',()=>{
  const inspect=id=>metadata(new URL('../assets/'+id+'.webp',import.meta.url));
  assert.deepEqual(inspect('rainforest'),{width:W,height:H,alpha:false});
  assert.deepEqual(inspect('conservatory'),{width:W,height:H,alpha:false});
  for(const id of [...Object.keys(SOCKETS),...gardenArt,...pollenArt,'pollen-pod','borrow-mushroom']){
    assert.equal(inspect(id).alpha,true,id);
  }
  for(const name of gardenArt.filter(id=>id!=='heart-bloom'&&id!=='borrow-mushroom-stem')){
    const {width,height}=inspect(name);
    assert.equal(width,height);
    assert.equal(width%4,0);
    assert.ok(width/4>=192);
  }
  assert.deepEqual(inspect('borrow-mushroom-stem'),{width:20,height:64,alpha:true});
  assert.deepEqual(inspect('borrow-mushroom-motion'),{width:832,height:832,alpha:true});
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
      if(image.art&&image.width===80&&image.height===80)art.push(['resin',...args]);
      if(['conservatory','rainforest'].includes(image.art?.[0]?.[0]))art.push([image.art[0][0]]);
    }
  },{get(target,key){
    if(key in target)return target[key];
    return (...args)=>{
      for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a),String(key));
      if(key.endsWith('Gradient'))return {addColorStop(){}};
    };
  }});
  return {width:0,height:0,getContext:()=>ctx,art,get depth(){return depth;},
    ownerDocument:globalThis.document,after(el){this.overlay=el;}
  };
}

function mockBrowser(){
  globalThis.Image=class {
    set src(path){
      const url=new URL(path);
      Object.assign(this,metadata(url));
      this.name=url.pathname.split('/').pop().split('.')[0];
      this.onload();
    }
  };
  globalThis.document={
    createElement:tag=>tag==='canvas'?canvas():{
      children:[],hidden:false,style:{},dataset:{},append(el){this.children.push(el);},setAttribute(){}
    }
  };
  globalThis.window={devicePixelRatio:2};
}

test('Renderer follows live physics: one round ball, then drain, growth and restart without ghost sprites',async()=>{
  mockBrowser();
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
  assert.deepEqual(frame(),['conservatory','chrome']);
  const [,left,top,w,h]=surface.art.at(-1);
  assert.equal(w,h);
  assert.equal(left+w/2,LAUNCH.x);
  assert.ok(Math.abs(top+h/2-projectY(LAUNCH.y,W,684*W/393))<1e-7);
  assert.ok(Math.abs(w/2-R)<=1);

  Object.assign(state,{phase:'playing',modules:['coil','magnet','vine'],shield:true,lit:7,charged:true});
  Object.assign(state.ball,{mode:'free',x:340,y:470,vx:270,vy:-810});
  frame({type:'grow',module:'coil',...SOCKETS.coil},{type:'bloom',...BUMPERS[0]},
    {type:'discharge',...SOCKETS.coil},{type:'bumper',i:0,...BUMPERS[0]});
  state.time=.25;
  assert.deepEqual(frame(),['conservatory','coil','magnet','vine','chrome']);
  state.shield=false;state.reducedMotion=true;
  assert.deepEqual(frame({type:'vine',...SOCKETS.vine}),['conservatory','coil','magnet','chrome']);
  state.ball.mode='drained';assert.deepEqual(frame(),['conservatory','coil','magnet']);
  state.modules=[];state.time=0;state.lit=0;state.ball.mode='ready';
  assert.deepEqual(frame({type:'reset'}),['conservatory','chrome']);
});

test('short screen: the pollen pod clears all five-post racks without moving its collision centre',async()=>{
  mockBrowser();
  const surface=canvas(), renderer=await createRenderer(surface,{polish:true,shifting:true});
  renderer.resize(W,H,1);
  const rack=createPillars(17),seen=new Set();
  const frame={time:2,dt:1/60,phase:'playing',modules:['coil'],lit:31,heartOpen:1,polish:true,
    angles:FLIPPERS.map(b=>b.rest),power:0,ball:{...LAUNCH,mode:'ready',vx:0,vy:0},
    pillars:rack.state,lampCount:5,blooms:4,reducedMotion:true};
  for(let n=1;n<40;n++){
    const lampCount=Math.min(5,3+Math.floor(n/2));
    rack.onEvent({type:'bloom',heart:true,lampCount});
    rack.advance(1,frame.ball);
    const {layout,posts}=rack.state;
    if(lampCount<5||seen.has(layout))continue;
    seen.add(layout);
    surface.art.length=0;
    renderer.render(frame);
    const pod=surface.overlay.children.find(el=>el.className==='pollen-pod');
    assert.ok(!surface.art.some(([name])=>name==='coil'||pollenArt.includes(name)));
    assert.equal(pod.dataset.art,'pollen-hit');
    assert.equal(pod.dataset.frame,'0');
    assert.ok(!pod.hidden);
    assert.equal(parseFloat(pod.style.left),100*SOCKETS.coil.x/W);
    assert.equal(parseFloat(pod.style.top),100*SOCKETS.coil.y/H);
    for(const p of posts)assert.ok(Math.hypot(p.x-SOCKETS.coil.x,p.y-SOCKETS.coil.y)>p.r+SOCKETS.coil.r);
    assert.equal(surface.depth,0);
  }
  assert.equal(seen.size,4);
});

test('living rack and last-shot practice share the botanical art on the default table',async()=>{
  mockBrowser();
  const surface=canvas(), renderer=await createRenderer(surface,{polish:true,shifting:true});
  const rack=createPillars(17);
  const f={time:0,dt:1/60,phase:'ready',modules:[],lit:0,heartOpen:0,angles:FLIPPERS.map(b=>b.rest),
    ball:{...LAUNCH,mode:'ready',vx:0,vy:0},power:0,pillars:rack.state,lampCount:3,blooms:0,reducedMotion:true};
  const draw=(events=[])=>{
    surface.art.length=0;
    renderer.render(f,events);
    assert.equal(surface.depth,0);
    const [water,lotus,...flowers]=surface.overlay.children;
    assert.equal(surface.overlay.hidden,!f.pillars);
    if(!f.pillars)return surface.art.map(([name])=>name);
    assert.deepEqual(surface.art.map(([name])=>name),['rainforest','resin']);
    return [water.dataset.art,lotus.hidden?null:lotus.dataset.art,...flowers.slice(0,5).filter(el=>!el.hidden).map(el=>el.dataset.frame)];
  };
  assert.deepEqual(draw(),['heart-bloom',null,'0','0','0']);
  f.phase='playing';f.lit=2;
  assert.deepEqual(draw(),['heart-bloom',null,'0','15','0']);
  f.lit=7;f.heartOpen=.93;
  assert.equal(draw()[1],null,'reduced motion holds back the flower until the sensor opens');
  f.heartOpen=1;
  assert.deepEqual(draw(),['lotus-pool-wave','lotus-rise','15','15','15']);
  const drill=createLastShot();
  f.drill=drill;
  f.reducedMotion=false;
  Object.assign(f,practiceGardenFrame(drill));
  assert.deepEqual(draw([{type:'reset'}]),['lotus-pool-wave','lotus-rise','15','15','15']);
  assert.deepEqual(f.pillars.posts.map(({i,...post})=>post),BUMPERS);
  assert.equal(drill.state.pillars,undefined,'art does not create a new solver layout');
  while(drill.preview)drill.step();
  for(let i=0;i<90&&!drill.result;i++)drill.step({left:i>=53&&i<57});
  assert.ok(drill.result.success);
  const [water,lotus]=surface.overlay.children;
  function showPractice(){
    Object.assign(f,practiceGardenFrame(drill));
    surface.art.length=0;
    renderer.render(f);
    assert.deepEqual(surface.art.map(([name])=>name),['rainforest']);
    assert.equal(water.dataset.art,lotus.hidden?'heart-bloom':'lotus-pool-wave');
    assert.equal(lotus.style.maskImage,'','no hole for the hidden silver ball');
    assert.ok(surface.overlay.children.slice(2,5).every(el=>el.dataset.frame==='15'));
  }
  showPractice();
  assert.equal(lotus.dataset.art,'lotus-fall');
  assert.equal(lotus.dataset.frame,'1');
  for(let i=0;i<32;i++)drill.step();
  showPractice();
  assert.equal(lotus.hidden,true);
  // Archives have their own renderer, never a second full-size canvas
  // inside the normal game.
  const archive=canvas(),legacy=await createRenderer(archive,{polish:true});
  f.pillars=null;f.drill={};f.ball.mode='ready';
  legacy.render(f,[{type:'reset'}]);
  assert.deepEqual(archive.art.map(([name])=>name),['conservatory','chrome']);
});

test('a blocked socket is never a raised flower; additions keep the other flowers, and reset clears the reward',async()=>{
  mockBrowser();
  const surface=canvas(), renderer=await createRenderer(surface,{polish:true,shifting:true});
  const rack=createPillars(17);
  const f={time:1,dt:1/60,phase:'playing',modules:[],lit:0,heartOpen:0,angles:FLIPPERS.map(b=>b.rest),
    ball:{...LAUNCH,mode:'free',vx:1,vy:0},power:0,pillars:rack.state,lampCount:3,blooms:0,reducedMotion:false};
  const draw=(events=[])=>{
    surface.art.length=0;
    renderer.render(f,events);
    assert.equal(surface.depth,0);
    assert.equal(surface.art.at(-1)[0],'resin');
    return surface.overlay.children.slice(2,7).filter(el=>!el.hidden).map(el=>el.dataset.frame);
  };
  draw();
  for(const count of [3,4,4,5,5]){
    const old=rack.state.posts.length;
    f.blooms++;f.lampCount=count;
    const bloom={type:'bloom',heart:true,lampCount:count,x:520,y:680};
    rack.onEvent(bloom);
    draw([bloom]);
    assert.equal(surface.overlay.children[1].dataset.art,'lotus-fall');
    f.time+=.5;
    rack.advance(.5,{mode:'free',...rack.state.motion.to.at(-1)});
    assert.equal(draw().length,count>old?old:0);
    rack.advance(.02,f.ball);
    f.time+=.02;
    assert.equal(draw().length,count);
    f.time+=.3;
    assert.deepEqual(draw(),Array(count).fill('0'));
  }
  Object.assign(f,{time:0,pillars:createPillars().state,blooms:0,lampCount:3});
  assert.deepEqual(draw([{type:'reset'}]),['0','0','0']);
  assert.equal(surface.overlay.children[0].dataset.art,'heart-bloom');
  assert.ok(surface.overlay.children[1].hidden,'reset removes the lotus');
});

test('pollen follows only a real seed or full charge, then lands on just the awarded flowers',async()=>{
  mockBrowser();
  const surface=canvas(),renderer=await createRenderer(surface,{polish:true,shifting:true});
  renderer.resize(W,H,1);
  const f={time:1,dt:1/60,phase:'playing',modules:['coil'],lit:0,heartOpen:0,
    angles:FLIPPERS.map(b=>b.rest),power:0,ball:{...SOCKETS.coil,mode:'free',vx:2,vy:3},
    pillars:createPillars(17).state,lampCount:3,blooms:0,reducedMotion:false};
  const all=cls=>surface.overlay.children.filter(el=>el.className===cls);
  const [pod]=all('pollen-pod'),[dust]=all('pollen-coat'),sprays=all('pollen-spray');
  renderer.render(f,[{type:'coil'}]);
  assert.ok(dust.hidden&&pod.style.maskImage.includes('50% 50%'));
  f.seed='coil';f.time+=.05;f.ball.x=640;
  renderer.render(f,[{type:'seed',source:'coil'}]);
  assert.ok(!dust.hidden);
  assert.equal(dust.dataset.frame,'0');
  assert.equal(parseFloat(dust.style.left),100*f.ball.x/W);
  f.seed=null;f.lit=5;
  renderer.render(f,[{type:'discharge',source:'bumper',lamps:5,seed:'coil'}]);
  assert.equal(dust.hidden,true);
  assert.deepEqual(sprays.map(el=>!el.hidden),[true,false,true,false,false]);
  f.time+=.4;f.charged=true;
  renderer.render(f);
  assert.equal(dust.dataset.frame,'1');
  assert.equal(pod.dataset.frame,'15');
  assert.ok(sprays.every(el=>el.hidden));
  f.charged=false;f.lit=7;
  renderer.render(f,[{type:'coil'},{type:'discharge',source:'coil',lamps:2}]);
  assert.equal(pod.dataset.frame,'9');
  assert.equal(dust.hidden,true);
  assert.deepEqual(sprays.map(el=>!el.hidden),[false,true,false,false,false]);
  f.time+=.5;
  renderer.render(f,[{type:'discharge',source:'bumper',seed:'vine',lamps:4}]);
  assert.equal(sprays[2].style.filter,'hue-rotate(52deg)');
  renderer.render(f,[{type:'discharge',source:'bumper',seed:'coil',lamps:4}]);
  assert.equal(sprays[2].style.filter,'');
  f.reducedMotion=true;renderer.render(f);
  assert.equal(pod.dataset.frame,'0');
  assert.ok(sprays.every(el=>el.hidden));
  f.modules=[];f.time=0;renderer.render(f,[{type:'reset'}]);
  assert.equal(pod.hidden,true);
  assert.ok(sprays.every(el=>el.hidden));
});

test('delayed accessories do not delay launch; a failed choice can be retried',async()=>{
  mockBrowser();
  const Base=globalThis.Image,waiting=[];
  globalThis.Image=class extends Base {
    set src(path){
      if(path.endsWith('pollen-hit.webp'))waiting.push(this);
      else super.src=path;
    }
  };
  const renderer=await createRenderer(canvas(),{polish:true,shifting:true});
  const first=renderer.prepare('coil');
  assert.equal(first,renderer.prepare('coil'));
  assert.equal(waiting.length,1);
  waiting[0].onerror();
  await assert.rejects(first,/Missing artwork/);
  const retry=renderer.prepare('coil');
  assert.equal(waiting.length,2);
  waiting[1].onload();
  await retry;
  assert.equal(renderer.prepare('coil'),undefined);
});
