// Fixed perches, with no force-field: only the occupied pad is solid.
export const FROG_PERCHES = [[728,344],[391,555],[799,801]]
  .map(([x,y],i)=>Object.freeze({x,y,i,r:[55,62,65][i]}));
const hopDuration=.40;
export function makeFrogChase(){
  const state={index:0,posts:[FROG_PERCHES[0]],hits:0,from:null,hop:1,splash:0};
  function hit(i){
    if(i!==state.index||!state.posts.length)return false;
    state.from=FROG_PERCHES[i];
    state.hits++;
    state.index=(state.index+1)%FROG_PERCHES.length;
    state.posts=[];state.hop=0;
    if(state.hits%3===0)state.splash=1.25;
    return true;
  }
  function advance(dt,ball){
    state.splash=Math.max(0,state.splash-dt);
    if(state.posts.length)return;
    state.hop=Math.min(1,state.hop+dt/hopDuration);
    const p=FROG_PERCHES[state.index];
    if(state.hop===1&&state.splash<=.56&&(ball.mode!=='free'||Math.hypot(ball.x-p.x,ball.y-p.y)>p.r+32))state.posts=[p];
  }
  return {state,hit,advance,onEvent(){}};
}
