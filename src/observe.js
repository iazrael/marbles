// Local, opt-in observation. No timers, telemetry transport or persistent identifiers.
import { STEP } from './contract.js';

const targets=new Set(['bumper','coil','magnet','ramp','heart']);
const windowTicks=Math.round(3/STEP);
const limit=128;

export function createObserver(variant){
  let current=null, launch=0, ball=0, tick=0, lastCluster=-1;
  const rows=[];
  const totals={shots:0,hits:0,clusters:0,empty:0,blooms:0,discharges:0,saves:0};
  function end(reason){
    if(!current)return;
    if(current.hits===0)totals.empty++;
    rows.push({...current,end:tick,reason});
    if(rows.length>limit)rows.shift();
    current=null;
  }
  function contact(e){
    if(e.type==='active_flip'){
      end('next');
      totals.shots++;
      current={ball,launch,tick,side:e.i,position:e.position,hits:0,clusters:0,first:null};
    }else if(e.type==='drain')end('drain');
    else if(current&&targets.has(e.type)){
      if(!current.hits)current.first=e.type==='bumper'?'bumper'+e.i:e.type;
      if(!current.hits||(tick-lastCluster)*STEP>=.080){
        lastCluster=tick;
        current.clusters++;totals.clusters++;
      }
      current.hits++;totals.hits++;
    }
  }
  return {
    launch(number){end('launch');launch++;ball=number;},
    step(contacts,flips){
      // An active strike can be suppressed by the sound cooldown. It carries
      // its own slot before/after the original contacts in this physical step.
      let i=0;
      for(let j=0;j<=contacts.length;j++){
        while(i<flips.length&&flips[i].slot===j)contact(flips[i++]);
        if(j<contacts.length)contact(contacts[j]);
      }
      tick++;
      // A snapshot taken immediately after processing tick 359 must already
      // contain the completed [0, 360) window. No extra step is required.
      if(current&&tick-current.tick>=windowTicks)end('timeout');
    },
    bonus(e){
      if(e.type==='bloom')totals.blooms++;
      if(e.type==='discharge')totals.discharges++;
      if(e.type==='save')totals.saves++;
    },
    snapshot(){
      return {variant,launch,ticks:tick,totals:{...totals},pending:current&&{...current},
        shots:rows.map(r=>({...r})),omitted:totals.shots-rows.length-Number(!!current)};
    }
  };
}
