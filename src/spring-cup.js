import { SOCKETS, R } from './contract.js';

const seat=SOCKETS.magnet;
const reach=seat.r+R/2;
const art='borrow-mushroom-motion';
// Contact, squash, release, overshoot, settle. Only a real cradle event
// gets the long low stroke; an ordinary shot can also miss the ramp.
const spring=[2,3,4,5,5,6,7,7,14,13];
const cradle=[8,8,9,10,10,10,11,11,7,13];

export function createCup(part,sprite,Y){
  const root=part('spring-root'),cup=part('spring-cup');
  let strike=null,planted=-1;
  function reset(){strike=null;planted=-1;}

  // Portrait projection stretches this fairway vertically. Root stays fixed.
  // The soft cup leans just enough to meet the real rim on approach and
  // releases there, rather than tracking the departing ball across the table.
  function bend(p){
    const dy=p.y-seat.y,d=Math.hypot(p.x-seat.x,dy);
    if(!d||d>=reach*2.5)return 0;
    const t=Math.min(1,(reach*2.5-d)/(1.5*reach));
    const gap=Y(seat.y+dy*reach/d)-Y(seat.y)-dy*reach/d;
    return Math.max(-65,Math.min(65,gap))*t*t*(3-2*t);
  }

  function draw(f,height,events){
    if(!f.modules?.includes('magnet')){
      if(!cup.hidden)root.hidden=cup.hidden=true;
      reset();
      return;
    }
    const {time,ball,magnetReady,reducedMotion,flowerRest=0}=f;
    for(const e of events){
      if(e.type==='grow'&&e.module==='magnet')planted=time;
      if(e.type==='magnet')strike={time,low:e.cradle,bend:bend(e)};
    }
    if(!flowerRest||ball.mode==='ready')strike=null;
    const age=strike?time-strike.time:Infinity;
    const frames=strike?.low?cradle:spring;
    const step=Math.floor(age/.03);
    let index=magnetReady?1:0,offset=0;
    if(!reducedMotion&&step<frames.length){
      index=frames[step];
      offset=strike.bend*Math.max(0,1-age/.14);
    }else if(flowerRest>0){
      index=reducedMotion||flowerRest>.28?12:flowerRest>.13?13:14;
    }else if(ball.mode==='free'&&!reducedMotion)offset=bend(ball);

    // Use game time (not CSS animation time) for pause and hidden tabs.
    const grow=reducedMotion?1:1-Math.max(0,1-(time-planted)/.32)**3;
    sprite(root,art,15,seat,208,height,ball);
    sprite(cup,art,index,seat,208*(.4+.6*grow),height,ball,offset);
    cup.style.opacity=String(grow);
  }
  return {draw,reset};
}
