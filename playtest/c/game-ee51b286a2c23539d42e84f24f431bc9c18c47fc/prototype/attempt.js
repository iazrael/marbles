// Isolated challenge. No match, storage, scores, or recorded statistics.
import {BUMPERS, HEART, STEP, R} from '../src/contract.js';
import {createPhysics} from '../src/physics.js';
import {scoringOrder} from '../src/rules.js';

const MICRO=STEP/3;
const opening=Math.ceil(HEART.opening/STEP);
export const hatch=12;

// Equal mass collision, solved between two synchronized 360 Hz microsteps.
// A ball in a raised track is on a different plane, never a free shot.
function separate(a,b){
  if(a.mode!=='free'||b.mode!=='free')return;
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  if(d>=2*R)return;
  const x=d?dx/d:1,y=d?dy/d:0;
  const depth=R-d*.5;
  a.x-=x*depth;a.y-=y*depth;
  b.x+=x*depth;b.y+=y*depth;
  const push=.88*Math.max(0,(a.vx-b.vx)*x+(a.vy-b.vy)*y);
  a.vx-=push*x;a.vy-=push*y;
  b.vx+=push*x;b.vy+=push*y;
}

export function createSplit(){
  const solvers=[0,1].map(()=>createPhysics({paired:true,polish:true}));
  const balls=solvers.map(p=>p.state.ball);
  let armed=false,settle=0,untouched=true;
  const a={
    ball:balls[0],dew:balls[1],phase:'playing',lit:3,side:null,tick:0,hearts:0,
    crackAt:-1,splitAt:-1,firstAt:-1,result:null,step,
    get remaining(){return settle;},
    get angles(){return solvers[balls[0].mode==='drained'?1:0].state.angles;},
    get focus(){return untouched&&a.tick>=228&&a.tick<286;},
    get cue(){
      if(!a.focus)return null;
      if(a.tick>=251&&a.tick<=272)return 0;
      if(a.tick>=275&&a.tick<=284)return 2;
      return null;
    },
    get open(){return a.side===null?0:Math.min(1,(a.tick-a.splitAt)/opening);}
  };
  solvers[0].launch(.05);

  function step({left=false,right=false}={}){
    if(a.phase!=='playing')return [];
    if(a.result){
      if(!--settle)a.phase='over';
      return [];
    }
    const now=a.tick;
    if(left||right)untouched=false;
    const output=[];
    if(a.side!==null&&now===a.splitAt+hatch){
      const lamp=BUMPERS[a.side];
      solvers[1].releaseAt(lamp.x,lamp.y+lamp.r+R+2,a.side===0?-140:140,100);
    }
    for(let micro=0;micro<3;micro++){
      const first=a.ball.mode==='drained'?1:0;
      for(let id=first;id<2;id++){
        const p=solvers[id],canHit=a.open===1&&!(a.hearts&(1<<id));
        const contacts=p.step(MICRO,{left,right,heart:canHit,returnRail:!a.hearts,
          other:balls[1-id],follow:id===first?null:solvers[first].state.angles});
        for(const e of scoringOrder({polish:true},contacts,p.flips)){
          output.push({...e,id});
          if(e.type==='active_flip'&&a.lit===7&&a.side===null)armed=true;
          if(e.type==='bumper'&&a.side===null){
            if(a.lit!==7){
              a.lit|=1<<e.i;
              if(a.lit===7){
                a.crackAt=now;
                output.push({type:'crack',x:e.x,y:e.y});
              }
            }else if(armed&&e.i!==1){
              a.side=e.i;a.splitAt=now;
              output.push({type:'split',i:e.i,...BUMPERS[e.i]});
            }
          }
          if(e.type==='heart'){
            if(!a.hearts)a.firstAt=now;
            a.hearts|=1<<id;
            output.push({type:'bloom',heart:true,x:HEART.x,y:HEART.y,id});
          }
        }
      }
      separate(...balls);
      // Simultaneous contacts count together. Don't give a later substep
      // the opportunity to turn a completed solo into a pair after a drain.
      if(a.hearts===3||a.hearts&&balls.some(b=>b.mode==='drained'))break;
    }
    a.tick++;
    const lost=balls.filter(b=>b.mode==='drained').length;
    // Losing either never consumes another life; play the survivor to
    // its own bloom or drain. No hidden timeout on a cradled ball.
    if(a.hearts===3){a.result='pair';settle=144;}
    else if(lost&&a.hearts){a.result='solo';settle=96;}
    else if(lost===2||lost&&a.side===null){a.result=a.side===null?'miss':'split';settle=32;}
    return output;
  }
  return a;
}
