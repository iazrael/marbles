// A separate, non-scoring attempt. Never pass a match, its observer or its
// physics instance here: the result screen remains an immutable point of return.
import { HEART, STEP } from './contract.js';
import { createPhysics } from './physics.js';

export function canPractice(s){
  return s.polish===true && s.phase==='over' && s.lit===7 && s.opening===0 && s.blooms===0;
}

const noInput={heart:true,left:false,right:false};
const contactLimit=96, flightLimit=96;
const obstacle=new Set(['wall','ramp','bumper','rescue']);
const hint={
  heart:'左板直击金心。再打一次，记住这一拍。',
  right:'球从金心右边掠过。瞄准金心，别借墙反弹。',
  left:'球从金心左边掠过。瞄准金心，别借墙反弹。',
  ramp:'球进了左坡。下一拍要从挡板直达金心。',
  obstacle:'球先碰到了障碍。下一拍别借墙反弹。',
  missed:'没接到球。银球越过中线时，点左半屏。',
  indirect:'这一拍没有直中。用挡板向上直击金心。'
};

export function createLastShot({retry=false,reduced=false}={}){
  const p=createPhysics({polish:true});
  p.launch(0);
  // Start just after a passive bounce on the right. Reconstruct ALL solver
  // state (including cooldowns) rather than copying a visible position.
  for(let i=0;i<184;i++)p.step(STEP,noInput);
  const {ball}=p.state;
  const shot={
    phase:'playing',state:p.state,preview:retry?48:84,step,trace:[],result:null,
    invalidate(){calibrated=false;},
    get acceptsPad(){return this.phase==='playing'&&!this.preview&&!this.result&&!strike;}
  };
  let elapsed=0,strike=null,settle=0,calibrated=true,press=-1,down=false,crossing=null;
  function finish(reason,contacts){
    const success=reason==='heart';
    let message=hint[reason];
    if(success){
      // Same centre, lighting, chime and petals as a real direct strike;
      // no points event and no further game logic, even during the flourish.
      contacts.push({type:'bloom',x:HEART.x,y:HEART.y,heart:true});
      if(strike.i===1)message='右板直击金心。再打一次，记住这一拍。';
    }else if(calibrated && strike?.i===0 && reason==='right' && press>=40 && press<=42){
      message='球偏右了。下次等球再靠近左板一点。';
    }else if(calibrated && strike?.i===0 && reason==='left' && press>=63 && press<=68){
      message='球偏左了。下次在球刚过中线时早一点弹。';
    }
    shot.result={reason,success,message};
    settle=success?(reduced?90:210):54;
    return contacts;
  }
  function step({left=false,right=false}={}){
    if(shot.phase!=='playing')return [];
    if(shot.preview){shot.preview--;return [];}
    if(shot.result){if(--settle===0)shot.phase='over';return [];}
    const t=elapsed++, x=ball.x,y=ball.y;
    if((left||right)&&!down){
      if(press!==-1||!left)calibrated=false;
      press=t;
    }
    down=left||right;
    const contacts=p.step(STEP,{left,right,heart:true});
    shot.trace.push([x,y]);
    if(shot.trace.length>48)shot.trace.shift();

    // Commands are not contacts; impacts can be silent. Only one upswing is
    // allowed. A held paddle may finish its stroke after the first hit.
    if(p.flips.length){
      if(strike||p.flips.length>1)return finish('indirect',contacts);
      strike={at:t,i:p.flips[0].i};
    }
    if(!strike){
      if(elapsed>=contactLimit||ball.mode==='drained')return finish('missed',contacts);
      return contacts;
    }
    // The original continuous sweep is the only authority for winning.
    // A coarse crossing is evidence for coaching on a miss, never a goal.
    if(contacts.some(e=>e.type==='heart'))return finish('heart',contacts);
    const deflection=contacts.find(e=>obstacle.has(e.type));
    if(deflection)return finish(deflection.type==='ramp'?'ramp':'obstacle',contacts);
    if(y>HEART.y&&ball.y<=HEART.y){
      const dx=x+(ball.x-x)*(y-HEART.y)/(y-ball.y)-HEART.x;
      // A grazing shot can STILL enter on the far half of the circle.
      // Remember the side, but do not adjudicate until it has cleared.
      if(Math.abs(dx)>HEART.r)crossing=dx<0?'left':'right';
    }
    if(ball.y<HEART.y-HEART.r||ball.mode==='drained'||t-strike.at>=flightLimit||ball.vy>=0){
      return finish(crossing??'indirect',contacts);
    }
    return contacts;
  }
  return shot;
}
