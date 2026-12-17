// One solid pod at the original post, never a flying collision target.
// Scoring is immediate. Only the awarded petals wait for the pollen to arrive.
import { SOCKETS } from './contract.js';

export const pollenArt=['pollen-hit','pollen-dust'];

export function createPollen(part,sprite){
  const pod=part('pollen-pod'),dust=part('pollen-coat');
  const sprays=Array.from({length:5},()=>part('pollen-spray'));
  const flights=sprays.map(()=>part('pollen-flight'));
  const origins=Array(5),arrivals=Array(5),travel=.16;
  const tint='hue-rotate(52deg)';
  let hitAt,full;
  function reset(){
    arrivals.fill(-100);
    origins.fill(null);
    hitAt=-100;
    full=false;
  }
  reset();
  function draw(f,height,events){
    const {time,ball,charged,reducedMotion,pillars:{posts}}=f;
    for(const e of events){
      if(e.type==='bloom')reset(); // slot numbers can be reused in the same frame
      if(e.type==='coil'){hitAt=time;full=false;}
      if(e.type==='bumper'&&arrivals[e.i]>time){
        // The actual ball got there first (possibly in the same render frame).
        arrivals[e.i]=time;
      }
      if(e.type==='discharge'){
        if(e.source==='coil'){hitAt=time;full=true;}
        const from=e.source==='coil'?SOCKETS.coil:posts[e.contact];
        for(let i=0;i<sprays.length;i++)if(e.lamps&(1<<i)){
          const relay=from&&(e.bonus&(1<<i));
          origins[i]=relay?from:null;
          arrivals[i]=time+(relay&&!reducedMotion?travel:0);
          sprays[i].style.filter=flights[i].style.filter=e.seed==='vine'?tint:'';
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

    if(ball.mode!=='drained'&&(charged||f.seed)){
      // These two frames have a transparent centre to keep the chrome visible.
      dust.style.filter=f.seed==='vine'?tint:'';
      sprite(dust,'pollen-dust',charged?1:0,ball,88,height,null);
    }else if(!dust.hidden)dust.hidden=true;
    for(let i=0;i<sprays.length;i++){
      const p=posts[i],from=origins[i],flight=flights[i];
      if(!p||!(f.lit&(1<<i)))arrivals[i]=-100;
      if(reducedMotion&&arrivals[i]>time)arrivals[i]=time;
      const age=time-arrivals[i];
      if(age<0&&from){
        // A compact drifting fleck of the same dust as on the ball, no
        // guide line. The sprite helper cuts out the moving silver ball.
        const t=1+age/travel,arc=Math.sin(Math.PI*t);
        const point={x:from.x+(p.x-from.x)*t,y:from.y+(p.y-from.y)*t-28*arc};
        sprite(flight,'pollen-dust',2,point,86+24*arc,height,ball);
      }else if(!flight.hidden)flight.hidden=true;
      if(age<0||age>=.29||reducedMotion&&!from){
        if(!sprays[i].hidden)sprays[i].hidden=true;
      }else sprite(sprays[i],'pollen-dust',reducedMotion?7:2+Math.floor(age*14/.29),p,178,height,ball);
    }
    return arrivals;
  }
  return {draw,reset};
}
