import { FLIPPERS, R, STEP } from './contract.js';

// Calibrated on the right cradle only. Bands are physical bat coordinates,
// never an elapsed-time script or an assertion that the next shot will hit.
const bat=FLIPPERS[1];
export const marks={lamp:[.20,.26],ramp:[.66,.915]};
export function createGuide(){
  let steady=0,armed=false,flight=0,shown=0;
  function clear(){
    steady=flight=0;
    armed=false;
    return null;
  }
  function step({angles,ball},input){
    if(ball.mode!=='free'||ball.y<870||ball.x<545)return clear();
    const angle=angles[1], ax=Math.cos(angle),ay=Math.sin(angle);
    const x=ball.x-bat.x,y=ball.y-bat.y;
    const along=ax*x+ay*y, normal=ax*y-ay*x;
    const position=along/bat.len;
    const gap=normal-R-(bat.base+(bat.tip-bat.base)*position);
    if(position<0||position>1||normal<0||gap>45)return clear();
    if(input.right){
      // A rolling ball slows below 45 at its turning point too. Only the
      // pocket against the return rail can actually hold it (centre .342).
      if(flight||angle!==bat.up||position<.31||position>.37||gap>5||
          Math.hypot(ball.vx,ball.vy)>=45)return clear();
      if(!armed){
        if(++steady*STEP<.18)return null;
        armed=true;shown++;
      }
    }else{
      if(!armed)return clear();
      // The bat springs down faster than the ball falls; keep the cradle
      // through this small gap, but reject a ball leaving the contact band.
      flight++;
      if(flight*STEP>.35&&gap>9)return clear();
    }
    let band=null;
    if(flight&&gap<=9)for(const [id,[a,b]] of Object.entries(marks)){
      if(position>=a&&position<=b)band=id;
    }
    return {band,copy:shown<=2};
  }
  return {step,clear};
}
