import {R} from "./contract.js";

// A finite physical tide bridge. Time advances only while a real ball is in play.
export const TIDE={y:1233,left:449,right:596,cycle:14,in:3.2,rise:.9,out:11};
export const tidePhase=t=>{
  const u=t%TIDE.cycle;
  const amount=Math.max(0,Math.min(1,(u-TIDE.in)/TIDE.rise,(TIDE.out+.8-u)/.8));
  return {cycle:Math.floor(t/TIDE.cycle),amount,open:u>=TIDE.in+TIDE.rise&&u<TIDE.out};
};
export function tideStrike(ball,startX,startY,held){
  const face=TIDE.y-R;
  if(ball.vy<=0||startY>face||ball.y<face)return false;
  const x=startX+(ball.x-startX)*(face-startY)/(ball.y-startY);
  if(x<TIDE.left||x>TIDE.right)return false;
  ball.y=face-.15;
  const target=held.left!==held.right?(held.left?350:713):(x<522?345:713);
  ball.vx=(target-x)*2.22;
  ball.vy=-1200;
  return true;
}
