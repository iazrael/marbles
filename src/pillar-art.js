// The table still paints the original ball. These transparent WebP sheets
// live above it in the DOM, with a local cut-out for the projected silver ball.
import { createCup } from './spring-cup.js';
import { createPollen } from './pollen.js';
import { HEART, SOCKETS, R, W } from './contract.js';

import { FROG_PERCHES } from './frog-chase.js';

export const gardenArt=['heart-bloom','lotus-pool-wave','lotus-rise','lotus-fall','garden-flower','borrow-mushroom-motion'];
const fallFraction=30/48; // 250 ms of the existing 400 ms rack transition.

export function lotusFrame(open,motion,reduced){
  if(open===1)return ['lotus-rise',15];
  if(open>0){
    if(reduced||open<.18)return null; // first, just the surface disturbance
    return ['lotus-rise',1+Math.floor(14*(open-.18)/.82)];
  }
  if(motion&&motion.progress<fallFraction){
    return ['lotus-fall',reduced?10:1+Math.floor(14*motion.progress/fallFraction)];
  }
  return null;
}

export function createGarden(field,Y,images){
  const element=kind=>{
    const el=field.ownerDocument.createElement('div');
    el.className=kind;
    return el;
  };
  const layer=element('garden');
  layer.setAttribute('aria-hidden','true');
  field.after(layer);
  function part(kind){
    const el=element(kind);
    layer.append(el);
    return el;
  }
  const water=part('pond'),lotus=part('lotus');
  const flowers=Array.from({length:5},()=>part('flower'));
  const husks=Array.from({length:5},()=>part('husk'));
  const cup=createCup(part,sprite,Y);
  const pollen=createPollen(part,sprite);
  const openingLeaf=part('opening-leaf');
  const frog=part('frog');
  const pads=FROG_PERCHES.map(()=>part('frog-pad'));
  frog.hidden=true;for(const pad of pads)pad.hidden=true;
  let leafStarted=-100,leafCaught=-100,leafReady=false;
  const brokenAt=Array(5).fill(-100), tappedAt=Array(5).fill(-100);
  let previous=0;
  function reset(){
    pollen.reset();
    previous=0;
    leafStarted=leafCaught=-100;leafReady=false;openingLeaf.hidden=true;
    cup.reset();
    brokenAt.fill(-100);
    tappedAt.fill(-100);
    layer.hidden=true;
  }

  const layoutCache=new WeakMap();
  function sprite(el,name,index,p,size,height,ball,offsetY=0,sizeY=size){
    // The compact 2×2 launch sheet contains the resting states from the
    // larger atlases. A slow or failed animation must never hide a target.
    let sheet=name,cell=index;
    if(!images[name]){
      sheet='garden-core';
      if(name==='garden-flower')cell=index===0?0:1;
      else if(name==='vine')cell=1; // a low jade leaf while detailed art arrives
      else if(name==='heart-bloom'||name==='lotus-pool-wave')cell=2;
      else if(name==='lotus-rise'&&index===15)cell=3;
      else {el.hidden=true;return;}
    }
    if(el.hidden)el.hidden=false;
    const y=Y(p.y)+offsetY, changed=el.dataset.sheet!==sheet;
    if(el.dataset.art!==name)el.dataset.art=name;
    const n=sheet==='garden-core'?2:(sheet==='heart-bloom'||sheet==='vine'||sheet==='frog')?1:4;
    if(changed){
      el.dataset.sheet=sheet;
      el.style.backgroundImage='url("'+images[sheet].src+'")';
      el.style.backgroundSize=(n*100)+'% '+(n*100)+'%';
    }
    if(changed||el.dataset.frame!==String(index)||el.dataset.cell!==String(cell)){
      el.dataset.frame=String(index);
      el.dataset.cell=String(cell);
      const step=n===1?0:100/(n-1);
      el.style.backgroundPosition=(cell%n*step)+'% '+(Math.floor(cell/n)*step)+'%';
    }
    let layout=layoutCache.get(el);
    if(!layout){layout={};layoutCache.set(el,layout);}
    if(layout.x!==p.x){layout.x=p.x;el.style.left=(100*p.x/W)+'%';}
    if(layout.y!==y||layout.height!==height){layout.y=y;layout.height=height;el.style.top=(100*y/height)+'%';}
    if(layout.size!==size){layout.size=size;el.style.width=(100*size/W)+'%';}
    if(name==='borrow-mushroom-motion'&&(layout.sizeY!==sizeY||layout.stemHeight!==height)){
      layout.sizeY=sizeY;layout.stemHeight=height;el.style.height=(100*sizeY/height)+'%';
    }
    // Only near the ball: the aperture includes the original silver bevel.
    if(!ball)return; // A pre-cut overlay attached to the silver ball itself.
    const dx=ball.x-p.x,dy=Y(ball.y)-y;
    const overlap=ball.mode!=='drained'&&Math.abs(dx)<size/2+R&&Math.abs(dy)<sizeY/2+R;
    const radius=(R+1)*100/size+'%';
    const radiusY=(R+1)*100/sizeY+'%';
    const center=(50+dx*100/size)+'% '+(50+dy*100/sizeY)+'%';
    const mask=overlap?'radial-gradient(ellipse '+radius+' '+radiusY+' at '+center+',transparent 98%,#000 108%)':'';
    if(layout.mask!==mask){
      layout.mask=mask;
      el.style.webkitMaskImage=mask;
      el.style.maskImage=mask;
    }
  }

  function draw(f,height,events=[]){
    if(!f.pillars){layer.hidden=true;return;}
    if(layer.hidden)layer.hidden=false;
    const {posts,motion}=f.pillars;
    const chase=f.frog;
    const {heartOpen,reducedMotion,lit,time}=f;
    const ball=f.drill?.result?.success?{...f.ball,mode:'drained'}:f.ball;
    for(const e of events){
      if(e.type==='launch'){leafCaught=leafStarted=-100;leafReady=false;}
      if(e.type==='launch_feed')leafCaught=time;
      if(e.type==='bloom'){previous=0;tappedAt.fill(-100);}
      if(e.type==='bumper'&&e.spent)tappedAt[e.i]=time;
    }
    if(f.openingLeaf&&!leafReady)leafStarted=time;
    leafReady=f.openingLeaf;
    const fadeLeaf=Math.max(0,1-(time-leafCaught)/.46);
    if(f.openingLeaf||fadeLeaf>0){
      const span=f.reducedMotion?1:Math.min(1,.25+(time-leafStarted)/.18);
      openingLeaf.style.opacity=String(f.openingLeaf ? .64 : fadeLeaf);
      sprite(openingLeaf,'vine',0,SOCKETS.vine,226*Math.max(.66,span),height,ball,12*(1-span));
    }else if(!openingLeaf.hidden)openingLeaf.hidden=true;
    const wave=chase?.splash>0||heartOpen>0||motion&&motion.progress<fallFraction;
    const ripple=reducedMotion?4:Math.floor(time*16/1.1)%16;
    sprite(water,wave?'lotus-pool-wave':'heart-bloom',wave?ripple:0,HEART,192,height,ball);
    const arrivals=pollen.draw(f,height,events);
    // Water may stir as soon as the score changes. If the final bud is
    // receiving pollen, fit the lotus rise into the remaining opening time.
    let open=heartOpen;
    if(open>0&&open<1){
      const age=Math.max(0,time-Math.max(...arrivals));
      open=Math.min(open,age/(age+HEART.opening*(1-open)));
    }
    const target=lotusFrame(chase?.splash>0?1:open,motion,reducedMotion);
    if(target)sprite(lotus,...target,HEART,240,height,ball);
    else if(!lotus.hidden)lotus.hidden=true;

    // A retired rack leaves dim, flat remnants behind until petals land.
    // No shadow or intact bud: these are no longer real, collidable posts.
    const fade=motion&&!motion.adding?Math.max(0,(motion.progress-fallFraction)/(1-fallFraction)):1;
    for(let i=0;i<husks.length;i++){
      const husk=husks[i],p=motion?.from[i];
      if(!p||fade>=1){if(!husk.hidden)husk.hidden=true;continue;}
      const opacity=reducedMotion?.43:.58*(1-fade);
      husk.style.opacity=String(opacity);
      sprite(husk,'garden-flower',15,p,192*p.r/53,height,ball);
    }

    // On additions, old slots are already live and may be struck again
    // even while the previous lotus is dropping its petals.
    for(let i=0;i<flowers.length;i++){
      const p=chase?null:posts[i],el=flowers[i],bit=1<<i;
      if(!p){if(!el.hidden)el.hidden=true;continue;}
      if(!f.drill&&(lit&~previous&bit)){brokenAt[i]=time;tappedAt[i]=-100;}
      const ageSinceBreak=time-Math.max(brokenAt[i],arrivals[i]);
      const hit=ageSinceBreak<0?0:Math.min(15,1+Math.floor(ageSinceBreak*14/.25));
      const index=lit&bit?(reducedMotion?15:hit):0;
      const resting=index===15;
      const age=time-tappedAt[i];
      const motion=resting&&!reducedMotion&&age<.13 ? Math.sin(age/.13*Math.PI*2)*(1-age/.13):0;
      if(el.dataset.calyx!==(resting?'true':'false'))el.dataset.calyx=String(resting);
      sprite(el,'garden-flower',index,p,192*p.r/53*(resting?1.07:1),height,ball,motion*4);
    }
    if(chase){
      const target=FROG_PERCHES[chase.index],from=chase.from??target;
      for(let i=0;i<pads.length;i++){
        const pad=pads[i],pt=FROG_PERCHES[i];
        pad.hidden=false;pad.style.left=(100*pt.x/W)+'%';pad.style.top=(100*Y(pt.y)/height)+'%';
        pad.classList.toggle('landing',i===chase.index&&chase.hop<1);
      }
      const q=reducedMotion?1:chase.hop;
      if(chase.splash>.56)frog.hidden=true;
      else sprite(frog,'frog',0,{x:from.x+(target.x-from.x)*q,y:from.y+(target.y-from.y)*q},(target.r+22)*2,height,ball,-110*Math.sin(q*Math.PI));
      frog.style.opacity=chase.posts.length?'1':q===1?'.65':'1';
    }else{frog.hidden=true;for(const pad of pads)pad.hidden=true;}
    cup.draw(f,height,events);
    previous=lit;
  }
  return {draw,reset};
}
