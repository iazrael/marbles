import {TIDE} from './tide-trial.js';
import { renderDensity } from './presentation.js';
import { createGarden, gardenArt } from './pillar-art.js';
import { iris, teaching } from './iris.js';
import { returnRail, bakeRunnel } from './return-rail.js';
import { marks } from './aim.js';
// 雨后温室 • rendered in world pixels. The photographs in assets are clean plates
// and individual pieces. The original table includes three unlit cap bodies; the
// living rack uses a clean plate from frame one. The silver ball is painted last.
import { W, H, R, BUMPERS, FLIPPERS, SOCKETS, RAMP, LAUNCH, HEART } from './contract.js';
import { createKinetics } from './kinetics.js';
import { pollenArt } from './pollen.js';
import { coilWidth, coilPin, coilCorona, coilY, drawCoil } from './electric.js';

const TAU=Math.PI*2;
const clamp=(a,lo=0,hi=1)=>Math.max(lo,Math.min(hi,a));
const color={gold:'#ffbe56',ice:'#66efff',jade:'#bcf474',lavender:'#e2adff'};
const layers=['conservatory','coil','magnet','vine','chrome'];
// Each solid bumper gets a rigid zone extending to the *ball centre* at
// contact, not just the edge of its decorative cap. The magnet is a field.
const firstTarget=Math.min(...BUMPERS.map(b=>b.y-b.r-R));
const lastTarget=Math.max(...BUMPERS.map(b=>b.y+b.r+R));
const coilReach=SOCKETS.coil.r+R;
const bands=[
  [0,0],[firstTarget,.29],[lastTarget,.29],
  [SOCKETS.coil.y-coilReach,.39],[SOCKETS.coil.y+coilReach,.39],
  [920,.79],[1200,.79],[H,1]
];
// Extra portrait space goes to scenery/open fairways, never through the pivot
// assembly or the trio of targets. Project the art and live bodies in lockstep.
const heartBands=[...bands.slice(0,5),[HEART.y+HEART.r,.39],...bands.slice(5)];
function weight(y,bands) {
  for(let i=1;i<bands.length;i++){
    const [b,v]=bands[i], [a,u]=bands[i-1];
    if(y<=b) return u+(v-u)*clamp((y-a)/(b-a));
  }
  return 1;
}
export function projectY(y,w,h,polish=false){ return y*w/W+(h-w*H/W)*weight(y,polish?heartBands:bands); }
const stops=(gradient, shades)=>{
  shades.forEach((s,i)=>gradient.addColorStop(i/(shades.length-1),s));
  return gradient;
};
function oval(c,x,y,rx,ry,fill,stroke,width=1) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,TAU);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function path(c,points,stroke,width=1,fill) {
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++) c.lineTo(...points[i]);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function loadAsset(id,priority='auto') {
  return new Promise((resolve,reject)=>{
    const pic=new Image();
    pic.fetchPriority=priority;
    pic.onload=()=>resolve([id,pic]);
    pic.onerror=()=>reject(new Error('Missing artwork: '+id));
    pic.src=new URL('../assets/'+id+'.webp',import.meta.url).href;
  });
}
async function shiftPlate(){
  const plate=document.getElementById?.('shiftPlate');
  if(plate){
    try{
      await plate.decode();
      return ['rainforest',plate];
    }catch{/* The selected AVIF may be unavailable. Retry the WebP. */}
  }
  return loadAsset('rainforest');
}

// A ball can reach the lotus immediately: all playable states (garden-core)
// are mandatory. None of the later animation sheets or accessories are.
// Prepare them during play; a late choice joins the existing request. Failed
// requests are evicted so a selection retries without losing the run.
async function tableArt(shifting){
  if(!shifting)return {images:Object.fromEntries(await Promise.all(layers.map(id=>loadAsset(id))))};
  const images=Object.fromEntries(await Promise.all([
    shiftPlate(), loadAsset('garden-core'),
  ]));
  const plate=images['rainforest'];
  document.body?.style.setProperty('--table-photo','url("'+(plate.currentSrc||plate.src)+'")');
  const pending=new Map();
  function warm(id){
    if(images[id])return;
    if(!pending.has(id)){
      const first=id==='garden-flower'||id==='lotus-rise'||id==='pollen-dust';
      const task=loadAsset(id,first?'high':'low').then(async ([,image])=>{
        // The larger C sheet is lazy; complete its decode before committing
        // the selected module so a fast launch never sees an empty fairway.
        if(id==='borrow-mushroom-motion'&&image.decode)await image.decode();
        images[id]=image;
      }).finally(()=>pending.delete(id));
      pending.set(id,task);
    }
    return pending.get(id);
  }
  const moduleArt={coil:'pollen-hit',magnet:'borrow-mushroom-motion',vine:'vine'};
  for(const id of [...gardenArt,...pollenArt,'vine']){
    if(id==='heart-bloom')continue; // static pond is in garden-core
    warm(id)?.catch(()=>{}); // Cosmetic layers degrade to the underlying art.
  }
  return {images,prepare:id=>warm(moduleArt[id])};
}

// Prebaked radial lights avoid expensive shadowBlur/backdrop filters.
function softSprite(tint){
  const t=document.createElement('canvas');t.width=t.height=160;
  const ctx=t.getContext('2d'), g=ctx.createRadialGradient(80,80,0,80,80,80);
  g.addColorStop(0,tint);g.addColorStop(.23,tint+'a0');g.addColorStop(.57,tint+'36');g.addColorStop(1,tint+'00');
  ctx.fillStyle=g;ctx.fillRect(0,0,160,160);
  return t;
}
const rampDots=[[243,700],[182,662],[119,604],[96,525],[111,462],[152,401],[236,356],[285,314],[298,273],[295,224],[326,194],[415,164],[540,151],[632,153],[687,170],[712,193]];
const metal=['#271b11','#be7e3b','#ffe9aa','#805123','#311f14','#aa7f42','#ffdb95','#42250d'];
const pearlescent=['#836743','#efdcba','#fff8e6','#e8d2b5','#ddccb6','#a57844'];
const bark=['#342616','#886344','#b29062','#72583c'];
const rootFace=['#fff0c4','#e1c085','#bd955a','#845f34'];
function resinSeed(){
  const sprite=document.createElement('canvas');
  sprite.width=sprite.height=80;
  const g=sprite.getContext('2d');
  g.scale(40/R,40/R);
  g.translate(R,R);
  oval(g,0,0,R-1,R-1,stops(g.createRadialGradient(-R*.29,-R*.31,0,0,0,R),
    ['#fffdeb','#fff4bd','#ffdb72','#f6aa37','#b95b16']));
  g.save();g.beginPath();g.arc(0,0,R-1,0,TAU);g.clip();
  for(const [y,alpha] of [[-3,.19],[.25,.26],[.66,.21]]){
    g.beginPath();g.moveTo(-R,.18*R);g.quadraticCurveTo(0,y*R*.6,R*.84,-.42*R);
    g.strokeStyle='rgba(166,92,35,'+alpha+')';g.lineWidth=1.15;g.stroke();
  }
  // A pale eccentric embryo suspended in the resin, not a mirrored horizon.
  g.beginPath();g.moveTo(-R*.55,R*.1);
  g.quadraticCurveTo(-R*.09,R*.5,R*.63,-R*.34);
  g.quadraticCurveTo(R*.1,R*.86,-R*.55,R*.1);
  g.fillStyle='#fff9ccf0';g.fill();
  oval(g,-R*.31,-R*.4,R*.25,R*.14,'#fffef6');
  oval(g,R*.27,R*.24,R*.075,R*.06,'#ffedaaae');
  g.restore();
  return sprite;
}
function bat(c,spec,angle,y,lit,hint,tapCue,receiving,natural=false){
  const flip=spec.x>W/2, len=spec.len;
  // A depth stack parallel to the table normal, not to the rotating bat.
  function outline(inset) {
    c.beginPath();c.moveTo(0,-spec.base+inset);
    c.lineTo(len,-spec.tip+inset);
    c.arc(len,0,spec.tip-inset,-Math.PI/2,Math.PI/2);
    c.lineTo(0,spec.base-inset);c.arc(0,0,spec.base-inset,Math.PI/2,Math.PI*1.5);
    c.closePath();
  }
  c.save(); c.translate(spec.x,y); if(flip)c.scale(-1,1);
  const a=flip?Math.PI-angle:angle;
  for(const [z,col] of [[25,'#0008'],[20,'#140f09'],[16,'#3d2e1b'],[12,'#261c12'],[7,'#513c25'],[4,'#936032']]){
    c.save();c.translate(0,z);c.rotate(a);
    outline(0);c.fillStyle=col;c.fill();c.restore();
  }
  c.rotate(a);outline(0);
  c.fillStyle=stops(c.createLinearGradient(-24,0,len+24,0),natural?bark:metal);c.fill();
  c.strokeStyle='#39200d';c.lineWidth=2.4;c.stroke();
  outline(4);c.fillStyle=stops(c.createLinearGradient(0,-28,0,28),natural?rootFace:pearlescent);c.fill();
  c.lineWidth=1.4;c.strokeStyle=natural?'#b18d63':'#fff0cf';c.stroke();
  c.save();outline(7);c.clip();
  if(natural){
    // Irregular grain follows the length of the root, not the light reflection.
    for(let i=0;i<7;i++){
      const h=-21+i*7;
      c.beginPath();c.moveTo(-28,h+6);c.bezierCurveTo(len*.22,h-17+i,len*.43,h+12,len+8,h*.46);
      c.strokeStyle=i%3?'#613b2460':'#f2deb280';c.lineWidth=i%3?1.4:2.2;c.stroke();
    }
  }else{
    const glint=c.createLinearGradient(0,0,len,0);
    glint.addColorStop(.16,'#fff0');glint.addColorStop(.48,'#ffebdf80');glint.addColorStop(.9,'#fffded2e');
    c.fillStyle=glint;c.fillRect(0,-32,len+32,64);
  }
  if(lit){c.fillStyle=natural?'#fff0b940':'#ffd46145';c.fillRect(0,-32,len+32,64);}
  if(hint&&flip){
    // Inlaid brass on ivory. Stay inside the existing face clip and below
    // the silver ball. A solid highlight, never a pulsing predicted path.
    for(const [id,[start,end]] of Object.entries(marks)){
      const x=start*len,w=(end-start)*len,active=hint.band===id;
      c.fillStyle=active?'#894413':'#a46b3a';
      c.fillRect(x,-25,w,50);
      c.fillStyle=active?'#ffec8e':'#e1b677';
      c.fillRect(x+3,-25,w-6,50);
      if(active && hint.polish){
        path(c,[[x-6,11],[x+w*.5,3],[x+w+6,11]],'#70311a',7);
        path(c,[[x-6,10],[x+w*.5,2],[x+w+6,10]],'#fffde3',3.5);
      }else if(id==='ramp'){
        for(let n=1;n<4;n++)path(c,[[x+w*n/4-3,9],[x+w*n/4+3,-9]],active?'#bd721c':'#a46b3a',3);
      }
    }
  }
  if(receiving){
    // Two enamel leaves in the face, not a floating target or flight path.
    const vine=receiving==='vine',coral=receiving==='cup';
    const lacquer=stops(c.createLinearGradient(0,-16,0,14),
      vine?['#264f28','#72a740','#144f31']:coral?['#913a26','#f47b53','#993326']:['#322353','#915db9','#352450']);
    for(const [from,to,bend] of [[36,112,-17],[86,188,19]]){
      c.beginPath();c.moveTo(from,1);
      c.quadraticCurveTo((from+to)/2,bend*1.55,to,-1);
      c.quadraticCurveTo((from+to)/2,-bend*.52,from,1);
      c.fillStyle=lacquer;c.fill();c.lineWidth=2;c.strokeStyle='#754920';c.stroke();
      path(c,[[from+9,0],[(from+to)/2,bend*.3],[to-9,0]],vine?'#d9ffa0':coral?'#ffedaf':'#ffe2fa',2.6);
    }
  }
  if(tapCue){
    // A short inset on the board itself signals when to tap. No prediction
    // or plane-spanning path, and the silver ball is still painted last.
    const near=len*.56, tip=len*.98;
    const warm=c.createLinearGradient(near,0,tip,0);
    warm.addColorStop(0,'#a46b3a00');
    warm.addColorStop(.24,'#a46b3a');
    warm.addColorStop(1,'#894413');
    c.fillStyle=warm;c.fillRect(near,-32,len-near+32,64);
    path(c,[[near+11,7],[near+28,-4],[tip,-4]],'#ffec8e',6);
    path(c,[[near+28,-9],[tip-10,-9]],'#fffde3',2.5);
  }
  c.restore();
  if(natural){
    // A folded sprout at the root instead of a machined pivot.
    c.beginPath();c.moveTo(-23,15);c.quadraticCurveTo(-26,-26,32,-15);
    c.quadraticCurveTo(20,15,-23,15);
    c.fillStyle=stops(c.createLinearGradient(-12,-12,7,17),['#c3d885','#769b46','#365231']);c.fill();
    c.lineWidth=2;c.strokeStyle='#4e5328';c.stroke();
    c.beginPath();c.moveTo(-21,14);c.quadraticCurveTo(-5,-3,25,-12);
    c.strokeStyle=lit?'#fff1b0':'#d8e59b';c.stroke();
  }else{
    oval(c,0,0,30,27,stops(c.createLinearGradient(-22,-9,22,9),metal),'#342616',2);
    oval(c,0,0,22,20,'#64411d','#f5d79b',2);
    oval(c,0,-2,17,15,stops(c.createLinearGradient(-9,-14,9,10),['#ffefc7','#975d25','#40250f','#dfaf64']),'#180d08',2);
    oval(c,0,-2,10,9,lit?'#ffe79e':'#675541','#e0ad67',1.6);
    path(c,[[-7,-2],[7,-2]],'#271d14',2.6);
  }
  c.restore();
}

export async function createRenderer(canvas,{polish=false,overlay=null,shifting=false,leafPreview=false}={}) {
  const projection=polish?heartBands:bands;
  const {images,prepare}=await tableArt(shifting);
  const c=canvas.getContext('2d',{alpha:false});
  const base=document.createElement('canvas');
  const sprites=new Map();
  const stamp=(ctx,col,x,y,rx,ry=rx,alpha=1)=>{
    if(alpha<=0||!Number.isFinite(x+y+rx+ry))return;
    if(!sprites.has(col))sprites.set(col,softSprite(col));
    const old=ctx.globalAlpha;ctx.globalAlpha=old*clamp(alpha);
    ctx.drawImage(sprites.get(col),x-rx,y-ry,rx*2,ry*2);ctx.globalAlpha=old;
  };
  const light=(...a)=>stamp(c,...a);
  let scale=1,extra=0,previousX=0,previousY=0,haveBall=false;
  const Y=y=>y+extra*weight(y,projection);
  const particles=[],flashes=[],trail=[];
  const coilHeight=shifting?0:coilWidth*images.coil.height/images.coil.width;
  let retract=0;
  const terminal=()=>{
    const [x,y]=coilPin('crown',coilWidth,coilHeight,retract);
    return [SOCKETS.coil.x+x,Y(SOCKETS.coil.y)+y];
  };
  const seedSprite=shifting?resinSeed():null;
  const garden=shifting?createGarden(canvas,Y,images):null;
  let twoLeaf=null;
  if(shifting&&leafPreview)import('./two-leaf-art.js')
    .then(({createTwoLeafArt})=>{twoLeaf=createTwoLeafArt(canvas,Y);})
    .catch(()=>{}); // Cosmetic preview failure must not block a playable table.
  const kinetics=createKinetics(c,Y,light,rampDots,shifting?null:terminal);
  let railExit=-100,runnel=null;
  let grown={}, hits=Array(5).fill(-100), surge=-100, vinePop=-100, rampGlow=-100, coilHit=-100,magHit=-100, fire=-100;
  const reset=()=>{
    particles.length=flashes.length=trail.length=0; haveBall=false; grown={};
    railExit=-100;kinetics.reset();garden?.reset();twoLeaf?.reset();hits.fill(-100);surge=vinePop=rampGlow=coilHit=magHit=fire=-100;
  };
  // Flush, inlaid, visibly unoccupied docking points. No false raised collision.
  function socket(ctx,key){
    const {x,y:y0}=SOCKETS[key],y=Y(y0),r=key==='coil'?61:51;
    const hex=(d)=>Array.from({length:6},(_,i)=>[x+d*Math.cos(i*TAU/6),y+d*.83*Math.sin(i*TAU/6)]);
    ctx.save();ctx.globalAlpha=.83;
    path(ctx,hex(r),'#081812',3,stops(ctx.createLinearGradient(x-r,y-r,x+r,y+r),metal));
    path(ctx,hex(r-5),'#b89154',1.8,'#23322c');
    oval(ctx,x,y,r*.58,r*.45,'#1d2420','#926134',2.9);
    oval(ctx,x,y+2,r*.44,r*.33,null,'#9f7b42',1.7);
    for(const [px,py] of hex(r-11))oval(ctx,px,py,3.6,3,'#c09b62','#130f0b',1.4);
    if(key==='coil')path(ctx,[[x+4,y-16],[x-12,y+2],[x-1,y+2],[x-5,y+16],[x+13,y-3],[x+3,y-3]],null,0,'#ab8c50');
    else for(let i=0;i<5;i++)oval(ctx,x+10*Math.sin(i*TAU/5),y-8*Math.cos(i*TAU/5),4,3.8,'#b19057');
    ctx.restore();
  }
  function resize(width,height,dpr=1){
    if(!width||!height)return;
    const density=renderDensity(width,dpr,shifting);
    const w=Math.round(width*density),h=Math.round(height*density);
    if(w===canvas.width&&h===canvas.height&&w===base.width&&h===base.height)return;
    canvas.width=base.width=w;canvas.height=base.height=h;scale=w/W;extra=h/scale-H;
    if(shifting)runnel=bakeRunnel(Y,images['garden-core']);
    paintBase(base,images[shifting?'rainforest':'conservatory'],w,h);
    trail.length=0;haveBall=false;
  }
  function paintBase(surface,plate,w,h){
    surface.width=w;surface.height=h;
    const b=surface.getContext('2d',{alpha:false});b.imageSmoothingQuality='high';
    for(let i=1;i<projection.length;i++){
      const a=projection[i-1][0],z=projection[i][0];
      const top=Math.round(Y(a)*scale),end=Math.round(Y(z)*scale);
      b.drawImage(plate,0,a,W,z-a,0,top,w,end-top);
    }
    b.setTransform(scale,0,0,scale,0,0);
    if(!shifting){socket(b,'coil');socket(b,'magnet');}
  }
  function lights(f){
    const t=f.reducedMotion?0:f.time;
    const flower=clamp(1-(f.time-surge)/1.1);
    c.save();c.globalCompositeOperation='lighter';
    light(color.gold,174,Y(157),170,96,.09+.03*Math.sin(t*2.8));
    light('#81d3fe',764,Y(95),252,152,.05+.18*flower);
    if(!f.reducedMotion){
      // Individual drops move only on the panes, never across the silver ball.
      for(let n=0;n<15;n++){
        const y=(n*53+t*(19+n%4*6))%119;
        const x=529+(n*71)%366;
        c.globalAlpha=.3*Math.sin(Math.PI*y/119);
        path(c,[[x,y],[x-1,y+7+n%4]],'#9accff',1.7);
      }
      c.globalAlpha=1;
    }
    for(let i=0;i<rampDots.length;i++){
      const [x,y]=rampDots[i];
      const phase=(t*.55-i/rampDots.length+2)%1;
      const activated=f.time-rampGlow<.92;
      const alpha=activated ? .18:.08+.16*Math.pow(phase,4);
      light(activated&&!f.pillars?color.ice:color.gold,x,Y(y),53,41,alpha);
    }
    const pulse=f.reducedMotion ? .5:.5+.5*Math.sin(4*t);
    light(f.charged&&!f.pillars?color.ice:color.gold,RAMP.x,Y(RAMP.y),56,42,.17+.13*pulse);
    if(f.pillars){c.restore();return;}
    for(const [i,post] of BUMPERS.entries()){
      c.save();
      c.translate(post.x,Y(post.y));
      const x=0,y=-(i===1?14:15);
      const hit=clamp(1-(f.time-hits[i])/.27),lit=(f.lit&(1<<i))!==0||flower>.24;
      if(lit||hit>0){
        const intensity=(lit ? .31+.04*pulse:0)+hit*.38;
        light('#ff951e',x,y,104,91,intensity);
        light('#ffb019',x,y+40,65,34,.55+hit*.22);
        oval(c,x,y+5,55+hit*14,32+hit*11,null,'#ffce6c95',3.2);
        c.save(); c.globalCompositeOperation='source-over';
        oval(c,x,y,36,21,stops(c.createRadialGradient(x-6,y-9,0,x,y,34),['#ffffd7','#ffd35a','#f5a022']),'#fff1b7',2.4);
        c.translate(x,y+2);
        for(const a of [-1.01,0,1.01]){
          c.save();c.rotate(a);c.beginPath();c.moveTo(0,1);
          c.quadraticCurveTo(-10,-8,0,-18);c.quadraticCurveTo(10,-8,0,1);
          c.fillStyle='#78511e';c.fill();c.restore();
        }
        c.restore();
      }else if(f.phase==='ready')light('#ffb25e',x,y,73,59,.07+.065*Math.sin(t*2.7+i));
      c.restore();
    }
    c.restore();
  }
  function plunger(f){
    const x=LAUNCH.x;
    const pulled=f.ball.mode==='ready'?f.power:0;
    const y=Y(LAUNCH.y+48*pulled)+R-1;
    const end=Y(1062)+27*pulled;
    if(shifting){
      // A curved living stem pulls a shallow stone cup. Its visible travel
      // is exactly that of the old plunger; no gameplay geometry is altered.
      c.save();
      c.beginPath();c.moveTo(x,y+7);c.bezierCurveTo(x-13,y+(end-y)*.32,x+9,end-34,x,end-5);
      c.lineWidth=25;c.strokeStyle='#292c1d';c.stroke();
      c.lineWidth=16;c.strokeStyle=stops(c.createLinearGradient(x-13,0,x+13,0),['#3b4b27','#9b9c59','#4b5934']);c.stroke();
      c.lineWidth=2;c.strokeStyle='#d4ce8b88';c.stroke();
      oval(c,x,end-5,28,17,'#3a4035','#212d27',3);
      oval(c,x-2,end-9,24,12,stops(c.createLinearGradient(x-17,end-19,x+19,end+3),['#a9a58a','#777b67','#454b40']),'#505344',1.5);
      oval(c,x-8,end-13,11,4,'#6a7b48');
      // Swept sepals cradle the seed; the plunger's contact point stays fixed.
      for(const side of [-1,1]){
        c.beginPath();c.moveTo(x,y+16);
        c.quadraticCurveTo(x+30*side,y+7,x+31*side,y-17);
        c.quadraticCurveTo(x+8*side,y-6,x,y+16);
        c.fillStyle=stops(c.createLinearGradient(x,y-14,x,y+16),['#c9d983','#77933c','#324628']);c.fill();
        c.strokeStyle='#334126';c.lineWidth=2;c.stroke();
      }
      if(f.phase==='ready'){
        light('#e2bc77',x,y+3,60,53,.18+pulled*.42);
        for(let i=0;i<6;i++){
          const sy=Y(797-i*35),sx=x-2-i*3,on=i<Math.round(6*pulled);
          const paint=on?'#ffeba8':'#b2a86f93';
          path(c,[[sx-10,sy+3],[sx+2,sy-5],[sx+10,sy-6]],paint,2.5);
          if(on)light('#e2bd73',sx+2,sy,21,17,.32);
        }
      }
      c.restore();return;
    }
    // The sliding barrel has a fluted grip and thin warm contact reflections.
    // An offset highlight on each visible coil conveys the tight helix.
    const brass=stops(c.createLinearGradient(x-27,0,x+27,0),metal);
    const crown=stops(c.createLinearGradient(x-18,end-14,x+15,end+7),
      ['#684019','#f3c579','#ffe7ad','#854d18','#4b301a']);
    c.save();
    c.fillStyle=stops(c.createLinearGradient(x-10,0,x+10,0),['#211609','#ffdfb1','#e7edf5','#665445','#160f09']);
    c.fillRect(x-10,y,20,end-y);
    for(let a=0;a<8;a++){
      const q=y+22+(end-y-74)*a/8;
      path(c,[[x-14,q+5],[x+14,q-4]],'#231b14',8);
      path(c,[[x-14,q+3],[x+14,q-6]],brass,5);
      path(c,[[x-12,q+1],[x-4,q-1.5]],'#ffdda1',1.5);
    }
    c.fillStyle=brass;
    oval(c,x,end-54,25,11,brass,'#2b210e',3);
    c.fillRect(x-25,end-53,50,49);
    for(let i=0;i<4;i++){
      const q=end-48+i*7;
      c.fillStyle='#1a110e95';c.fillRect(x-25,q,50,3);
      c.fillStyle='#fddd9e70';c.fillRect(x-24,q+3,48,1.6);
    }
    oval(c,x,end-4,28,17,brass,'#261a11',2);
    oval(c,x,end-6,22,12,crown,'#36210b',2);
    oval(c,x,end-6,14,8,'#654118','#edcd83',2);
    oval(c,x,end-6,9,5,crown);
    oval(c,x,y+8,26,13,'#2a2015','#4b2d10',3);
    oval(c,x,y+5,25,12,brass,'#cf9f64',2);
    oval(c,x,y+3,19,9,'#281d15','#8c5a25',2);
    if(f.phase==='ready'){
      light(color.gold,x,y+3,68,62,.26+pulled*.45);
      for(let i=0;i<6;i++){
        const q=Y(797-i*35);
        const sx=x-2-i*3;
        const on=i<Math.round(6*pulled);
        path(c,[[sx-10,q+4],[sx,q-3],[sx+10,q+4]],on?'#ffedac':'#f1a14877',3.5);
        if(on)light('#ec9e40',sx,q,27,20,.55);
      }
    }
    c.restore();
  }
  function moduleArt(f,key){
    const {x,y:y0}=SOCKETS[key],y=Y(y0);
    const elapsed=f.time-(grown[key]??-100);
    const grow=f.reducedMotion?1:clamp(elapsed/.63);
    const sz=1-(1-grow)**3+Math.sin(grow*Math.PI)*.05;
    if(sz<.001)return;
    const coil=key==='coil',mag=key==='magnet';
    if((coil||mag)&&f.pillars)return;
    const half=coil?coilWidth/2:mag?100:123;
    const width=half*2, height=images[key].height*width/images[key].width;
    const hit=clamp(1-(f.time-(coil?coilHit:magHit))/.29);
    const t=f.reducedMotion?0:f.time;
    c.save(); c.translate(x,y);
    if(key==='vine'&&!f.shield){c.restore();return;}
    c.scale(sz,sz);
    // The brass foot ends 4% above the trim edge. Seat it at the same
    // forward tangent as the physical post, not at the texture boundary.
    const dy=coil?height*.96-SOCKETS.coil.r:mag?height*.61:height*.48;
    const dx=coil?-10:0;
    stamp(c,'#000000',3,coil?62:mag?31:14,half*.99,coil?67:mag?55:27,.8);
    stamp(c,'#000000',9,coil?67:mag?33:16,half*.79,coil?55:mag?41:24,.72);
    if(coil&&retract)drawCoil(c,images.coil,-half+dx,width,height,retract);
    else c.drawImage(images[key],-half+dx,-dy,width,height);
    c.globalCompositeOperation='lighter';
    if(coil){
      light(color.ice,0,coilY(.36,height,retract),41,102-retract*.55,.34+hit*.42+.08*Math.sin(t*3.8));
      light(color.gold,-4,-dy+height*.886,42,42,.35);
      const [tx,ty]=coilPin('crown',width,height,retract);
      const glow=(f.charged?.38:.14)+hit*.22;
      light(color.ice,tx,ty,29,24,glow);
      if(!f.reducedMotion)coilCorona(c,light,width,height,t,f.charged,retract);
    } else if(mag){
      light(color.lavender,0,-height*.28,62,52,.35+hit*.5+.13*Math.sin(t*3));
      const u=(t*.65)%1;
      oval(c,0,0,122-u*62,91-u*45,null,'#ca8cff4d',2.2);
      if(f.magnetReady){
        // Hold the left bat to close the flower's three silver claws.
        light(color.lavender,0,-11,100,90,.56);
        for(let i=0;i<3;i++){
          c.save();c.rotate(i*TAU/3+t*.91);
          c.beginPath();c.arc(0,0,67,-.54,.48);
          c.strokeStyle='#db9efe';c.lineWidth=5;c.stroke();
          light('#fbd6ff',59,31,18,16,.82);c.restore();
        }
      }
    }else light(color.jade,0,10,151,40,.16+.07*Math.sin(t*3));
    c.restore();
  }
  function burst(x,y,t,col,count,kind='spark'){
    for(let i=0;i<count&&particles.length<104;i++){
      const a=Math.random()*TAU,v=60+Math.random()*(kind==='petal'?235:156);
      particles.push({x,y,t,col,kind,a,life:(kind==='petal' ? .69:.14)+Math.random()*(kind==='petal' ? .59:.23),
        vx:Math.cos(a)*v,vy:Math.sin(a)*v-(kind==='petal'?119:44),size:(kind==='petal'?5:1.4)*(1+Math.random())});
    }
  }
  const signature=new Set(['launch','flipper','bumper','ramp','discharge','bloom']);
  if(polish)for(const type of ['pull','open','vine','magnet','seed'])signature.add(type);
  function ingest(f,events){
    const t=f.time;
    for(const e of events){
      const {x,y,type}=e;
      if(type==='reset'){reset();continue;}
      if(type==='save'||type==='drain'||type==='launch'){haveBall=false;trail.length=0;}
      if(type==='rail_exit'){railExit=t;continue;}
      if(type==='launch')fire=t;
      if(type==='bumper')hits[e.i]=t;
      if(type==='grow')grown[e.module]=t;
      if(type==='coil')coilHit=t;
      if(type==='ramp')rampGlow=t;
      if(f.pillars&&(type==='discharge'||type==='ramp'||type==='magnet'||type==='pull'||
        type==='seed'&&e.source==='coil'||type==='grow'&&['coil','magnet'].includes(e.module)))continue;
      if(type==='magnet')magHit=t;
      if(type==='vine')vinePop=t;
      if(type==='bloom'){
        surge=t;
        if(!f.pillars&&!f.reducedMotion)for(const [px,py] of [[315,410],[740,405],[172,905],[892,905],[535,574]])burst(px,py,t+.47,'#ffe4b8',9,'petal');
      }
      // The living rack supplies its own contact, awakening and reward cues.
      // In particular, never light a fresh unlit bud with the old rack's bloom.
      if(f.pillars&&(type==='bumper'||type==='open'||type==='bloom'||type==='coil'))continue;
      if(polish && (type==='heart'||type==='open'&&f.reducedMotion))continue;
      if(signature.has(type)&&!f.reducedMotion){
        if(type!=='flipper'||(e.strength??1)>=.13)kinetics.add(f.pillars&&type==='seed'?{...e,local:true}:e,t);
        continue;
      }
      if(!Number.isFinite(x+y))continue;
      const hue=type==='coil'||type==='ramp'||type==='discharge'||type==='tide'?color.ice:
        type==='magnet'?color.lavender:type==='vine'||type==='grow'?color.jade:color.gold;
      const minor=type==='wall'||type==='flipper';
      const energy=minor?(e.strength??1):1;
      if(energy<.13)continue;
      if(flashes.length<20)flashes.push({x,y,t,col:hue,energy,size:minor?56:115});
      if(!f.reducedMotion)burst(x,y,t,hue,minor?3:type==='grow'?15:9,type==='grow'||type==='vine'?'petal':'spark');
    }
  }
  function effects(f){
    const t=f.time;
    c.save(); c.globalCompositeOperation='lighter';
    for(let i=flashes.length-1;i>=0;i--){
      const e=flashes[i],u=(t-e.t)/.27;
      if(u>=1){flashes.splice(i,1);continue;}
      light(e.col,e.x,Y(e.y),e.size,e.size*.82,(1-u)*.55*e.energy);
      if(!f.reducedMotion&&e.size>76){
        c.globalAlpha=.58*(1-u);
        oval(c,e.x,Y(e.y),21+80*u,17+66*u,null,e.col,2.8);
        c.globalAlpha=1;
      }
    }
    if(t-vinePop<.43)light(color.jade,524,Y(1198),160,80,.7*(1-(t-vinePop)/.43));
    if(t-fire<.2)light(color.gold,1029,Y(910),50,102,.7*(1-(t-fire)/.2));
    for(let i=particles.length-1;i>=0;i--){
      const e=particles[i],age=t-e.t,u=age/e.life;
      if(u>=1||f.reducedMotion){particles.splice(i,1);continue;}
      if(u<0)continue;
      const x=e.x+e.vx*age,y=Y(e.y+e.vy*age+135*age*age);
      c.globalAlpha=clamp((1-u)*1.55);
      if(e.kind==='petal'){
        // Ivory translucent sepals, not additive sparks. Fan open before falling.
        c.save();
        c.globalCompositeOperation='source-over';
        c.globalAlpha*=clamp(age*6);
        c.translate(x,y);c.rotate(e.a+age*4.2);
        c.scale(e.size,e.size*(.36+.5*Math.abs(Math.sin(e.a+6*age))));
        c.beginPath();c.moveTo(-1.1,0);c.bezierCurveTo(.2,-1.45,1,-.78,1,.04);
        c.bezierCurveTo(1,.83,.26,1,-1.1,0);
        c.fillStyle=e.col;c.fill();
        path(c,[[-1.1,0],[.42,-.05]],'#a68245b3',.21);
        c.restore();
      }else path(c,[[x,y],[x-e.vx*.035,y-e.vy*.035]],e.col,e.size);
    }
    c.restore();
  }
  function marble(f){
    const b=f.ball;
    if(b.mode==='drained'){haveBall=false;trail.length=0;return;}
    const charged=f.charged||b.mode==='ramp';
    const x=b.x,y=Y(b.y),speed=Math.hypot(b.vx,b.vy);
    const chargeTint=f.pillars?color.gold:color.ice;
    const aura=f.seed==='coil'?chargeTint:f.seed==='vine'?color.jade:
      f.receiving==='magnet'?(f.pillars?'#ff986a':color.lavender):f.receiving==='vine'?color.jade:null;
    const tint=charged?chargeTint:aura||(shifting?'#ffe39a':'#d5ecfd');
    c.save();
    if(haveBall&&f.dt>0&&speed>50&&!f.reducedMotion&&Math.hypot(x-previousX,y-previousY)<172){
      trail.push({x:previousX,y:previousY,t:f.time});
      if(trail.length>14)trail.shift();
    }
    previousX=x;previousY=y;haveBall=true;
    while(trail.length&&f.time-trail[0].t>(charged ? .122:.051))trail.shift();
    c.globalCompositeOperation='lighter';
    if(!f.reducedMotion&&trail.length){
      // One continuous tail; drawing overlapping additive round-caps separately
      // leaves a dotted line at high speed and varies the glow with frame rate.
      const first=trail[0];
      if(Math.hypot(x-first.x,y-first.y)>1){
        const streak=c.createLinearGradient(first.x,first.y,x,y);
        streak.addColorStop(0,tint+'00');streak.addColorStop(.65,tint+(charged?'57':'28'));
        streak.addColorStop(1,tint+(charged?'b0':'5f'));
        c.beginPath();c.moveTo(first.x,first.y);
        for(let i=1;i<trail.length;i++)c.lineTo(trail[i].x,trail[i].y);
        c.lineTo(x,y);c.strokeStyle=streak;c.lineWidth=charged?16:10;c.stroke();
        if(charged){c.lineWidth=3;c.stroke();}
      }
    }
    c.globalAlpha=1;c.globalCompositeOperation='source-over';
    light('#000000',x+5,y+23,40,21,.95);
    oval(c,x+3,y+19,21,10,'#0007');
    c.globalCompositeOperation='lighter';
    light(tint,x,y,charged?74:46,charged?65:42,charged ? .64:.32);
    if(f.seed&&!charged&&!(f.pillars&&f.seed==='coil')){
      const a=f.reducedMotion?0:f.time*3.2;
      light(aura,x,y,68,68,.57);
      // A paired crescent travels with the ball. Full charge retains its
      // longer blue tail and unbroken rim instead of this seed emblem.
      for(const angle of [a,a+Math.PI]){
        c.beginPath();c.arc(x,y,R+8,angle,angle+2.08);
        c.lineWidth=4;c.strokeStyle=aura;c.stroke();
        light(aura,x+32*Math.cos(angle),y+32*Math.sin(angle),17,17,.92);
      }
    }
    if(b.mode==='ready')light('#fff3ce',x,y,54,50,.37+(f.reducedMotion?0:.12*Math.sin(f.time*4)));
    c.globalCompositeOperation='source-over';
    c.save();c.beginPath();c.arc(x,y,R,0,TAU);c.clip();
    if(shifting)c.drawImage(seedSprite,x-R-1,y-R-1,2*R+2,2*R+2);
    else{
      c.drawImage(images.chrome,x-R-1,y-R-1,2*R+2,2*R+2);
      c.globalCompositeOperation='screen';
      light('#dcecff',x-6+7*Math.sin(b.x*.016),y-10,12,8,.62);
    }
    c.restore();
    oval(c,x,y,R,R,null,charged?(f.pillars?'#ffdc7c':'#76fbff'):shifting?'#693218':'#f9f4d9cd',charged?2.9:1.5);
    c.restore();
  }
  function render(f,events=[]){
    ingest(f,events);
    c.setTransform(1,0,0,1,0,0);
    const shifted=f.pillars?.layout>=0;
    // Tuck the tallest module during the first shuffle so it keeps clear
    // of the nearest flowers on short screens.
    retract=shifted?104:0;
    if(f.pillars?.motion&&f.blooms===1&&!f.reducedMotion)retract*=f.pillars.motion.progress;
    c.drawImage(base,0,0);
    c.setTransform(scale,0,0,scale,0,0);
    c.lineJoin='round';c.lineCap='round';
    lights(f);
    if(polish){
      const riding=f.companion?.mode==='return'?{...f,ball:f.companion}:f;
      returnRail(c,Y,light,riding,f.time-railExit,runnel);
      if(!f.pillars)iris(c,Y,light,f,f.time-surge);
    }
    garden?.draw(f,H+extra,events);
    twoLeaf?.draw(f,H+extra,events);
    if(polish)teaching(c,Y,light,f.hint,f.pillars?.posts);
    if(f.tide) {
      const {amount,open,used,age}=f.tide,t=f.time;
      if((amount&&!used)||age<.55){
        const strength=used?Math.max(0,1-age/.55):amount;
        const level=TIDE.y+(open?0:18*(1-amount));
        const y=Y(level),mid=(TIDE.left+TIDE.right)/2,r=(TIDE.right-TIDE.left)/2;
        c.save();c.globalAlpha=strength;
        light('#86ffda',mid,y-10,138,64,.28);
        const wash=c.createLinearGradient(0,y-13,0,y+47);
        wash.addColorStop(0,'#c3f9dd');wash.addColorStop(.22,'#63cbac');wash.addColorStop(.74,'#225b50');wash.addColorStop(1,'#123b3300');
        c.fillStyle=wash;c.beginPath();
        c.moveTo(mid-r,y);c.quadraticCurveTo(mid,y-19,mid+r,y);
        c.quadraticCurveTo(mid+r-22,y+51,mid,y+53);
        c.quadraticCurveTo(mid-r+18,y+50,mid-r,y);c.fill();
        for(let j=0;j<4;j++){
          const dy=j*9+(used?age*40:0), shimmer=f.reducedMotion?0:Math.sin(t*5+j)*4;
          c.beginPath();c.moveTo(mid-r+10+j*8,y+dy);c.quadraticCurveTo(mid+shimmer,y+dy-15,mid+r-10-j*8,y+dy);
          c.strokeStyle=j===0?'#efffde':'#b4f6cf8a';c.lineWidth=j===0?4.1:1.5;c.stroke();
        }
        c.restore();
      }
    }
    plunger(f);
    for(const key of f.modules)moduleArt(f,key);
    for(let i=0;i<2;i++){
      const left=i===0;
      const inlay=left?(f.magnetReady||f.receiving==='magnet'?(f.pillars?'cup':'magnet'):null):
        (f.receiving==='vine'?'vine':null);
      bat(c,FLIPPERS[i],f.angles[i],Y(FLIPPERS[i].y),left?f.left:f.right,f.hint,left&&f.drill?.tapCue,inlay,shifting);
    }
    effects(f);
    kinetics.draw(f.time,f.reducedMotion,f.pillars?.posts??BUMPERS);
    overlay?.inlay(c,Y,light,f);
    if(!f.drill?.result?.success)marble(f);
    overlay?.foreground(c,Y,light,f);
  }
  resize(canvas.clientWidth||W,canvas.clientHeight||H,window.devicePixelRatio||1);
  return {resize,render,prepare};
}
