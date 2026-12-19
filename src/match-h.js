// The two routes are earned by contact; this state machine never moves a ball.
import {HEART} from './contract.js';
import {track} from './tracks.js';
export const feedTrack=track([[1029,851],[1023,779],[977,490],[902,295],[797,232],[608,221],[488,243],[344,373],[206,464],[163,603],[166,766],[187,889],[239,1008]]);
const coords=[[[389,562],[536,313],[713,545]],[[332,613],[499,324],[674,585]]];
export function matchPillars(){
 const row=n=>coords[n].map(([x,y],i)=>({x,y,i,r:i===1?40:47}));
 const state={layout:0,posts:row(0),motion:null};let elapsed=0;
 return {state,onEvent(e){if(e.type!=='bloom')return;const from=state.posts;state.layout=1-state.layout;state.posts=[];state.motion={from,to:row(state.layout),adding:false,progress:0};elapsed=0;},
 advance(dt,b){const m=state.motion;if(!m)return;m.progress=Math.min(1,(elapsed+=dt)/.42);if(m.progress===1&&!m.to.some(p=>b.mode==='free'&&Math.hypot(b.x-p.x,b.y-p.y)<p.r+36)){state.posts=m.to;state.motion=null;}}};
}
export const matchDefaults=()=>({matchH:true,rootUsed:false,attack:false,creek:false,claim:false,arrived:false,routesWon:0,precise:0});
export function matchHit(s,e){
 const out=[];if(s.phase!=='playing')return out;
 const close=()=>{s.route=null;s.lit=0;s.attack=s.creek=s.claim=s.arrived=false;s.opening=0;};
 if(e.type==='drain'){close();if(s.saver&&s.protection>0){s.saver=false;s.saved=true;s.phase='ready';out.push({type:'save',x:e.x,y:e.y});}else if(s.number>=3){s.phase='over';}else{s.number++;s.phase='ready';s.saved=false;}s.saver=false;s.protection=0;return out;}
 if(e.type==='arrival'){if(s.route){if(s.attack)close();else s.arrived=true;}return out;}
 if(e.type==='active_flip'){s.claim=!s.route;s.creek=false;if(s.route&&s.arrived)s.attack=true;return out;}
 if(e.type==='first_contact'&&s.claim){s.claim=false;if(e.kind==='bumper'&&(e.i===0||e.i===2)){
 s.route=e.i===0?'left':'right';s.lit=1<<e.i;s.opening=.18;s.score+=250;out.push({type:'open',x:HEART.x,y:HEART.y});
 if(s.route==='left'&&!s.rootUsed){s.rootUsed=true;out.push({type:'root_return',x:e.x,y:e.y});}
 }return out;}
 if(e.type==='creek_enter'&&s.route==='right'&&s.attack)s.creek=true;
 if(e.type==='heart'&&s.attack&&s.route){const route=s.route;const precision=route==='right'&&s.creek;s.routesWon|=route==='left'?1:2;if(precision)s.precise++;
 s.blooms++;s.score+=3000;s.bloomTime=.6;s.rootUsed=false;close();
 out.push({type:'bloom',x:HEART.x,y:HEART.y,heart:true,lampCount:3,route,precision,points:3000});
 if(s.blooms===3)s.phase='over';}
 return out;
}
