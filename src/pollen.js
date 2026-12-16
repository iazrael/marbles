// One solid pod at the original post, never a flying collision target.
// Keep all blooms, scoring and relay consumption in rules.js. The ball's
// pollen comes from the current frame, not the last contact's animation.
import { SOCKETS } from './contract.js';

export const pollenArt=['pollen-hit','pollen-dust'];

export function createPollen(part,sprite){
  const pod=part('pollen-pod'),dust=part('pollen-coat');
  const sprays=Array.from({length:5},()=>part('pollen-spray'));
  const brokenAt=Array(5).fill(-100);
  let hitAt=-100,full=false;
  function reset(){
    brokenAt.fill(-100);
    hitAt=-100;
    full=false;
  }
  function draw(f,height,events){
    const {time,ball,charged,reducedMotion,pillars}=f;
    for(const e of events){
      if(e.type==='coil'){hitAt=time;full=false;}
      if(e.type==='discharge'){
        if(e.source==='coil'){hitAt=time;full=true;}
        // Every newly broken flower releases pollen at its actual position.
        // No bolt or line connecting targets, and no flash on a spent bud.
        for(let i=0;i<sprays.length;i++)if(e.lamps&(1<<i)){
          brokenAt[i]=time;
          sprays[i].style.filter=e.seed==='vine'?'hue-rotate(52deg)':'';
        }
      }
    }
    if(f.modules?.includes('coil')){
      // The pod fills 166 px of a 256 px cell. Frame 0 is the resting pod,
      // 1–8 contact, 9–14 full broadcast, 15 loaded and waiting for a hit.
      const age=time-hitAt;
      const index=reducedMotion||age>=.32?(charged?15:0):
        (full?9:1)+Math.floor(age*(full?6:8)/.32);
      sprite(pod,'pollen-hit',index,SOCKETS.coil,256,height,ball);
    }else if(!pod.hidden)pod.hidden=true;

    if(ball.mode!=='drained'&&(charged||f.seed==='coil')){
      // These two frames have a transparent centre to keep the chrome visible.
      sprite(dust,'pollen-dust',charged?1:0,ball,88,height,null);
    }else if(!dust.hidden)dust.hidden=true;
    for(let i=0;i<sprays.length;i++){
      const p=pillars.posts[i],age=time-brokenAt[i];
      if(reducedMotion||!p||age>=.29||!(f.lit&(1<<i))){
        if(!sprays[i].hidden)sprays[i].hidden=true;
      }else sprite(sprays[i],'pollen-dust',2+Math.floor(age*14/.29),p,178,height,ball);
    }
  }
  return {draw,reset};
}
