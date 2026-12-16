// A separate, non-scoring attempt. Never pass a match, its observer or its
// physics instance here: the result screen remains an immutable point of return.
import { BUMPERS, HEART, STEP } from './contract.js';
import { createPhysics } from './physics.js';

export function canPractice(s){
  return s.polish===true && s.phase==='over' && s.lit===7 && s.opening===0 && s.blooms===0;
}

const practicePosts=BUMPERS.map((post,i)=>({...post,i}));
export function practiceGardenFrame(shot){
  const bloomAge=shot.bloomAge;
  return {
    // The practice still uses the fixed solver. This rack describes its art,
    // not a new layout or a planted set of colliders.
    pillars:{layout:-1,posts:practicePosts,motion:bloomAge===null?null:{adding:true,from:practicePosts,progress:bloomAge/(48*STEP)}},
    lit:7,heartOpen:bloomAge===null?1:0,softCalyx:true,
  };
}

const noInput={heart:true,left:false,right:false};
const contactLimit=96, flightLimit=240;
// Measured from the deterministic left-paddle input sweep at a 4-tick tap.
const cueStart=43, cueEnd=63;
const obstacle=new Set(['wall','ramp','bumper','rescue']);
const hint={
  heart:'金心命中。再打一次，记住这一拍。',
  right:'球从金心右边掠过。下次试试左挡板亮起时再按。',
  left:'球从金心左边掠过。下次试试左挡板亮起时再按。',
  ramp:'球进了左坡，没有进入金心。',
  obstacle:'球反弹后没进金心。',
  missed:'没接到球。等左挡板亮起再按。',
  indirect:'这一拍没有打进金心。'
};

export function createLastShot({retry=false,reduced=false,onImpact}={}){
  const p=createPhysics({polish:true,onImpact});
  p.launch(0);
  // Start just after a passive bounce on the right. Reconstruct ALL solver
  // state (including cooldowns) rather than copying a visible position.
  for(let i=0;i<184;i++)p.step(STEP,noInput);
  const {ball}=p.state;
  const successSettle=reduced?90:210;
  const shot={
    phase:'playing',state:p.state,preview:retry?48:84,step,result:null,
    get bloomAge(){return this.result?.success?(successSettle-settle)*STEP:null;},
    get acceptsPad(){return this.phase==='playing'&&!this.preview&&!this.result&&!strike;},
    get tapCue(){return this.acceptsPad&&!tapped&&elapsed>=cueStart&&elapsed<=cueEnd;}
  };
  let elapsed=0,strike=null,settle=0,tapped=false,crossing=null,deflection=null;
  function finish(reason,contacts){
    const success=reason==='heart';
    const message=hint[reason];
    if(success){
      // Same centre, lighting, chime and petals as a scoring strike;
      // no points event and no further game logic, even during the flourish.
      contacts.push({type:'bloom',x:HEART.x,y:HEART.y,heart:true});
    }
    shot.result={reason,success,message};
    settle=success?successSettle:54;
    return contacts;
  }
  function step({left=false,right=false}={}){
    if(shot.phase!=='playing')return [];
    if(shot.preview){shot.preview--;return [];}
    if(shot.result){if(--settle===0)shot.phase='over';return [];}
    const t=elapsed++, x=ball.x,y=ball.y;
    if(left||right)tapped=true;
    const contacts=p.step(STEP,{left,right,heart:true});

    // An attempt teaches one strike, but its actual rebounds stay live.
    // Check the swept contact before an incidental second touch in this tick.
    if(contacts.some(e=>e.type==='heart'))return finish('heart',contacts);
    if(p.flips.length){
      if(strike||p.flips.length>1)return finish('indirect',contacts);
      strike={at:t};
    }
    if(!strike){
      if(elapsed>=contactLimit||ball.mode==='drained')return finish('missed',contacts);
      return contacts;
    }
    const rebound=contacts.find(e=>obstacle.has(e.type));
    if(rebound&&!deflection)deflection=rebound.type==='ramp'?'ramp':'obstacle';
    if(y>HEART.y&&ball.y<=HEART.y){
      const dx=x+(ball.x-x)*(y-HEART.y)/(y-ball.y)-HEART.x;
      if(Math.abs(dx)>HEART.r)crossing=dx<0?'left':'right';
    }
    if(ball.mode==='drained'||t-strike.at>=flightLimit){
      return finish(deflection??crossing??'indirect',contacts);
    }
    return contacts;
  }
  return shot;
}
