// Presentation-only shot recognition. The rules/solver never read this state.
import { W } from './contract.js';
export function createTwoLeaf(){
  let side=null,revealed=false,ramp=false,cross=false,spent=false,splashAt=null;
  function observe(event,litBefore,extras,time){
    const {type,i,post}=event;
    if(type==='active_flip'){
      side=i===0||i===1?i:null;
      return;
    }
    if(['launch','drain','heart','rail_exit','launch_feed','vine','rescue','magnet'].includes(type))side=null;
    if(side!==null&&type==='ramp'){
      ramp=true;side=null;
    }
    if(side!==null&&type==='bumper'&&post&&Number.isInteger(i)&&i>=0&&i<5&&!(litBefore&(1<<i))){
      // Use the target's physical half, not where the player's thumb landed.
      if(side===0?post.x>W/2:post.x<W/2)cross=true;
      side=null;
    }
    if(extras.some(e=>e.type==='bloom'&&e.heart)){
      if(revealed&&ramp&&cross&&!spent){spent=true;splashAt=time;}
      revealed=true;
    }
  }
  function view(time,lotusOpen=false){
    return {
      visible:revealed&&!lotusOpen,ramp,cross,dew:ramp&&cross&&!spent,
      splash:splashAt===null?null:Math.max(0,time-splashAt)
    };
  }
  return {observe,view};
}
