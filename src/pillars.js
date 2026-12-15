import { BUMPERS, R, STEP } from './contract.js';

// Each prefix is a playable rack. Both rows sit entirely in rigid projection
// bands, leaving ball-width lanes to the heart, coil and both track exits.
const originals=BUMPERS.map((p,i)=>({...p,i}));
const layouts=[
  [[448,328],[599,295],[609,540], [746,336],[390,567]],
  [[284,544],[455,337],[634,305], [433,540],[782,340]],
  [[448,322],[610,336],[783,344], [291,547],[600,539]],
  [[285,541],[583,303],[735,329], [615,543],[434,539]],
].map(row=>row.map(([x,y],i)=>({x,y,r:44,i})));
const duration=48*STEP;

export function createPillars(layoutSeed=1){
  let seed=layoutSeed>>>0,elapsed=0;
  const state={layout:-1,posts:originals,motion:null};
  function onEvent(e){
    if(e.type!=='bloom'||!e.heart)return;
    const from=state.motion?.to??state.posts;
    const adding=e.lampCount>from.length;
    if(!adding){
      // A single seeded draw per shuffle, never the same rack twice.
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const choices=layouts.length-(state.layout<0?0:1);
      const jump=1+Math.floor(seed/4294967296*choices);
      state.layout=(state.layout+jump)%layouts.length;
      state.posts=[]; // Only the sliders below the glass stop colliding.
    }
    const to=layouts[state.layout].slice(0,e.lampCount);
    state.motion={from,to,adding,progress:0};
    elapsed=0;
  }
  function advance(dt,ball){
    const move=state.motion;
    if(!move)return;
    elapsed+=dt;
    move.progress=Math.min(1,elapsed/duration);
    if(move.progress<1)return;
    // Existing posts keep colliding throughout an addition. Never emerge
    // under a free ball, even if that means briefly waiting at the socket.
    if(ball.mode==='free'&&move.to.some((p,i)=>i>=state.posts.length&&Math.hypot(ball.x-p.x,ball.y-p.y)<R+p.r+12))return;
    state.posts=move.to;
    state.motion=null;
  }
  return {state,onEvent,advance};
}
