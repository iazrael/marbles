import { BUMPERS, R, STEP } from './contract.js';

// Each prefix is a playable rack. Both rows sit entirely in rigid projection
// bands, leaving ball-width lanes to the heart, coil and both track exits.
const originals=BUMPERS.map((p,i)=>({...p,i}));
const rack=row=>row.map(([x,y],i)=>({x,y,r:44,i}));
// Only 1.4 recordings use these four layouts. Keep their seeded order.
const legacyLayouts=[
  [[448,328],[599,295],[609,540], [746,336],[390,567]],
  [[284,544],[455,337],[634,305], [433,540],[782,340]],
  [[448,322],[610,336],[783,344], [291,547],[600,539]],
  [[285,541],[583,303],[735,329], [615,543],[434,539]],
].map(rack);

// Keep the whole r+R contact disc inside a rigid portrait band:
// upper centres y=256..344, lower centres y=539..680.
const opening=rack([[391,555],[514,300],[728,344]]);
const gardenLayouts=[
  [[442,322],[603,302],[783,344], [292,550],[599,539]], // arch: return from the ramp
  [[286,544],[457,337],[609,543], [630,300],[436,540]], // cut: cross between the low buds
].map(rack);
const duration=48*STEP;

export function createPillars(layoutSeed=1,gardenRacks=false){
  const layouts=gardenRacks?gardenLayouts:legacyLayouts;
  let seed=layoutSeed>>>0,elapsed=0;
  const state={layout:-1,posts:gardenRacks?opening:originals,motion:null};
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
