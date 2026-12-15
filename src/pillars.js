import { BUMPERS, R, STEP } from './contract.js';

// Index pairs share a circuit. Keep every settled target and its contact ring
// in one rigid projection band, clear of the launch, ramp and coil.
const originals=BUMPERS.map((p,i)=>({...p,i}));
const layouts=[
  [[426,348],[501,357], [540,244],[614,244], [657,357],[731,347]],
  [[322,531],[400,549], [477,322],[548,279], [689,351],[768,337]],
  [[398,350],[471,320], [503,534],[583,530], [579,248],[653,257]],
  [[432,347],[464,265], [555,350],[621,301], [748,352],[807,310]],
].map(row=>row.map(([x,y],n)=>({x,y,r:30,i:n>>1})));
const duration=48*STEP;

export function createPillars(layoutSeed=1){
  let seed=layoutSeed>>>0,elapsed=0;
  const state={layout:-1,posts:originals,motion:null};
  function onEvent(e){
    if(e.type==='open'&&state.layout===-1)state.layout=0;
    else if(e.type==='bloom'&&e.heart){
      // One draw per confirmed goal, independent of frame rate and VFX.
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const jump=1+Math.floor(seed/4294967296*(layouts.length-1));
      state.layout=(state.layout+jump)%layouts.length;
    }else return;
    const from=state.motion?.to??state.posts;
    state.motion={from,to:layouts[state.layout],progress:0};
    state.posts=[]; // The recessed sliders are not physical bumpers.
    elapsed=0;
  }
  function advance(dt,ball){
    const move=state.motion;
    if(!move)return;
    elapsed+=dt;
    move.progress=Math.min(1,elapsed/duration);
    if(move.progress<1)return;
    // Never pop a post up through a ball. A whole circuit rises together.
    if(ball.mode==='free'&&move.to.some(p=>Math.hypot(ball.x-p.x,ball.y-p.y)<R+p.r+12))return;
    state.posts=move.to;
    state.motion=null;
  }
  return {state,onEvent,advance};
}
