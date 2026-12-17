// Rendering alone is smoothed. Never feed an interpolated coordinate back
// into collision, scoring, audio, controls, or exported replay events.
import { STEP } from './contract.js';

export function createBallPresentation(){
  let identity=null,x=0,y=0,mode=null;
  const visual={};
  function capture(ball){
    identity=ball;x=ball.x;y=ball.y;mode=ball.mode;
  }
  function sample(ball,remaining){
    if(identity!==ball||mode!==ball.mode||mode==='ready'||mode==='drained')return ball;
    const a=Math.min(1,Math.max(0,remaining/STEP));
    Object.assign(visual,ball,{x:x+(ball.x-x)*a,y:y+(ball.y-y)*a});
    return visual;
  }
  return {capture,sample,reset:()=>{identity=null;}};
}

export function renderDensity(width,dpr,botanical){
  const cap=botanical&&width<=460?2.25:3;
  return Math.min(Math.max(dpr,1),cap,1320/width);
}
