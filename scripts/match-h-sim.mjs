// Fixed physical clock, ordinary 10-tick button presses, no state injection.
import {createPhysics} from '../src/physics.js';
import {newRun,fire,tick,applyHit,scoringOrder} from '../src/rules.js';
export function simulate(taps,cap=2000,{stop=false,power=.5}={}){
 const s=newRun({matchH:true,polish:true,shifting:true,flowerRoutes:true});
 const p=createPhysics({matchH:true,polish:true,shifting:true});
 const marks=[],opps=[];let waiting=0,old=false;
 for(let t=0;t<cap;t++){
 if(s.phase==='over')break;
 if(s.phase==='ready'){if(waiting++<12)continue;waiting=0;fire(s);p.launch(power,{feed:s.saver});}
 const inputs={left:false,right:false,heart:!!s.route&&s.arrived,route:s.route,lit:s.lit};
 for(const [start,side,len=10] of taps)if(t>=start&&t<start+len)inputs[side]=true;
 const b=p.state.ball;
 if(b.mode==='free'&&b.y>895&&[0,1].some(i=>Math.hypot(b.x-(i?834:211),b.y-1069)<274)&&!inputs.left&&!inputs.right){if(!old)opps.push([t,b.x<530?'left':'right']);old=true;}else old=false;
 const hits=p.step(1/120,inputs);tick(s,1/120,b.mode);
 for(const e of scoringOrder(s,hits,p.flips)){
 const extras=applyHit(s,e,p.state.pillars.posts);
 if(['active_flip','first_contact','creek_enter','arrival','heart','drain'].includes(e.type))marks.push([t,e.type,e.kind||'',e.i??'',s.route,s.blooms]);
 for(const add of extras){if(add.type==='root_return')p.rootFromHit();p.pillars.onEvent(add);}
 if(e.type==='drain'&&s.phase==='ready'){p.park();break;}
 }
 if(stop&&marks.some(x=>x[1]==='first_contact'))break;
 }
 return {s,marks,opps};
}
