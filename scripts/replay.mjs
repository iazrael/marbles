// Fixed-step *effective* input, after single-hand mapping and pulse latching.
// An interval [a,b) starts at zero-based tick a and ends before b. No wall-clock RNG,
// clock, state patching or synthesized contacts. The driver also accepts the
// historical solver/rules pair for independent differential tests.
import { STEP } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import * as rules from '../src/rules.js';
import { createGuide, createTutor } from '../src/aim.js';
import { createObserver } from '../src/observe.js';

function pressed(ranges,step){
  return ranges?.some(([start,end])=>step>=start&&step<end)??false;
}

export function replay({launches,choices=[]}, {
  aim=false,cashout=false,observe=false,polish=false,shifting=false,openingFeed=false,gardenRacks=false,layoutSeed,physics=createPhysics,logic=rules,onStep,onScore
}={}){
  const p=physics({observe,polish,shifting,gardenRacks,layoutSeed}),game=logic.newRun({polish,shifting,cashout}),events=[];
  const meter=observe?createObserver(aim?'B':'A'):null;
  let guide=aim?(polish?createTutor():createGuide()):null;
  for(const [index,shot] of launches.entries()){
    const {power,left,right,ready=1}=shot;
    const launch=index+1;
    const record=(step,event)=>events.push({launch,ball:game.number,step,...event});
    if(game.phase==='over')break;
    if(game.phase==='choice'){
      const grow=logic.choose(game,choices[game.number-1]);
      if(!grow)throw Error('Invalid growth at launch '+launch);
      record(-1,grow);
    }
    if(!Number.isFinite(power)||power<0||power>1||!Number.isSafeInteger(ready)||ready<0)
      throw Error('Invalid launch '+launch);
    p.park();
    // Optional negative ticks describe pads held before the ball is released.
    const input=step=>({heart:polish&&logic.canHitHeart(game),cashout,returnRail:cashout||polish&&game.blooms===0,
      power:step<0?power:0,lit:game.lit,modules:game.modules,shield:game.shield&&!game.saver,
      left:pressed(left,step),right:pressed(right,step)});
    for(let n=-ready;n<0;n++)p.step(STEP,input(n));
    record(-1,logic.fire(game));
    p.launch(power,{feed:openingFeed&&game.saver});
    meter?.launch(game.number);
    for(let n=0;game.phase==='playing';n++){
      if(n>=120/STEP)throw Error('No drain at launch '+launch+' within 120 s');
      const controls=input(n);
      const contacts=p.step(STEP,controls);
      logic.tick(game,STEP,p.state.ball.mode);
      meter?.step(contacts,p.flips);
      controls.blockTutor=game.lit===rules.lampMask(game)||game.bloomTime>0||game.charged||!!game.seed||!!game.receiving;
      const hint=guide?.step(p.state,controls,contacts,p.flips);
      const ordered=logic.scoringOrder?.(game,contacts,p.flips)??contacts;
      for(const e of ordered){
        const gain=game.score;
        const litBefore=game.lit;
        const extras=logic.applyHit(game,e,p.state.pillars?.posts);
        onScore?.(e,litBefore,extras,n);
        if(e.type!=='active_flip')record(n,{...e,points:game.score-gain});
        for(const extra of extras){
          p.pillars?.onEvent(extra);
          if(extra.type==='open'){
            guide?.clear();
            if(p.pillars)guide=null;
          }
          meter?.bonus(extra);
          record(n,extra);
        }
      }
      onStep?.({launch,step:n,hint,learned:guide?.learned,state:p.state,flips:p.flips,contacts});
    }
    guide?.clear();
  }
  return {game,events,stats:meter?.snapshot()};
}
