// Playtest D uses the archived two-solver architecture: each ball has real
// collisions but both share the same paddles and fixed-step clock.
import {BUMPERS, HEART, STEP, R} from '../src/contract.js';
import {createPhysics} from '../src/physics.js';
import {scoringOrder} from '../src/rules.js';
const HATCH=144, MICRO=STEP/3;
export function createTwins(){
  const solvers=[0,1].map(()=>createPhysics({paired:true,polish:true,shifting:true}));
  const balls=solvers.map(p=>p.state.ball);
  const a={ball:balls[0],dew:balls[1],tick:0,lit:0,hearts:0,firstAt:-1,
    hatchAt:-1,rescueAt:-1,rescueBy:-1,endAt:-1,result:null,phase:'playing',step,
    get angles(){return solvers[balls[0].mode==='drained'?1:0].state.angles;},
    get open(){return a.hatchAt<0?0:Math.min(1,(a.tick-a.hatchAt)/40);}
  };
  solvers[0].launch(.19);
  function separate(){
    const [p,q]=balls;
    if(p.mode!=='free'||q.mode!=='free')return;
    const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
    if(d>=2*R)return;
    const nx=d?dx/d:1,ny=d?dy/d:0;
    const move=(2*R-d)*.5,j=.88*Math.max(0,(p.vx-q.vx)*nx+(p.vy-q.vy)*ny);
    p.x-=move*nx;p.y-=move*ny;q.x+=move*nx;q.y+=move*ny;
    p.vx-=j*nx;p.vy-=j*ny;q.vx+=j*nx;q.vy+=j*ny;
  }
  function finish(result){a.result=result;a.endAt=a.tick;}
  function step({left=false,right=false}={}){
    if(a.result){if(++a.tick-a.endAt>=100)a.phase='over';return [];}
    const out=[];
    if(a.hatchAt<0&&(a.tick>=HATCH||a.ball.mode==='drained')){
      a.hatchAt=a.tick;
      solvers[1].releaseAt(520,730,-120,350);
      out.push({type:'rescue',x:520,y:730});
    }
    for(let i=0;i<3;i++){
      const leader=balls[0].mode==='drained'?1:0;
      for(let id=leader;id<2;id++){
        if(id===1&&a.hatchAt<0)continue;
        const p=solvers[id];
        const contacts=p.step(MICRO,{left,right,heart:a.open===1&&!(a.hearts&(1<<id)),
          returnRail:true,other:id===0&&a.hatchAt<0?null:balls[1-id],
          follow:id===leader?null:solvers[leader].state.angles});
        for(const e of scoringOrder({polish:true},contacts,p.flips)){
          out.push({...e,id});
          if(e.type==='bumper')a.lit|=1<<e.i;
          if(e.type==='heart'){
            a.hearts|=1<<id;
            if(a.firstAt<0)a.firstAt=a.tick;
            out.push({type:'bloom',heart:true,x:HEART.x,y:HEART.y,id});
          }
        }
      }
      separate();
      if(a.hearts===3){finish('pair');break;}
      if(a.hatchAt>=0){
        const down=balls.map(b=>b.mode==='drained');
        if(down[0]&&down[1]){finish(a.hearts?'solo':'lost');break;}
        if((down[0]||down[1])&&a.rescueAt<0){
          const id=down[0]?0:1, mate=balls[1-id];
          const x=mate.x<520?688:350;
          const angles=solvers[1-id].state.angles.slice();
          solvers[id].park();
          solvers[id].state.angles.splice(0,2,...angles);
          solvers[id].releaseAt(x,1005,x<520?255:-255,-820);
          a.rescueAt=a.tick;a.rescueBy=1-id;
          out.push({type:'rescue',id,x,y:1005});
        }
      }
    }
    a.tick++;
    return out;
  }
  return a;
}
export {BUMPERS};
