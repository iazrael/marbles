import { DRAIN, HEART, LAUNCH, SOCKETS } from './contract.js';

import {matchDefaults,matchHit} from './match-h.js';
export const PARTS = Object.freeze({
  coil: { name: '引雷柱', place: '右上', effect: '带电撞柱，一次点亮三灯', hint: '左坡充电，再撞右上引雷柱' },
  magnet: { name: '磁花', place: '右下', effect: '吸住来球，弹向左侧坡道', hint: '撞右下磁花，借力上左坡' },
  vine: { name: '救球藤', place: '漏口', effect: '接住一次漏球，送回台面', hint: '漏口的藤蔓可救一次球' },
});
import { flowerSide } from './flower-route.js';

const SHIELD_TIME = 3;
const CHAIN_TIME = 2.5;
const LIGHT_TIME = .92;

export const POLISHED_PARTS = {
  coil: {...PARTS.coil, effect:'击球撞柱，撞灯补一盏'},
  magnet: {...PARTS.magnet, effect:'按住左侧，入花送左板', hint:'入花前按住左侧，可在左板托球'},
  vine: {...PARTS.vine, effect:'救回反击，撞灯补一盏', hint:'救球藤回送时，按住右板接球'},
};

// Completed hearts, not openings, set the target count for the entire run.
// Classic, the archived editions and the standalone drill keep three lamps.
export function lampCount(s) {
  return s.matchH?3:s.shifting ? Math.min(5,3+Math.floor(s.blooms/2)) : 3;
}
export function lampMask(s) { return (1<<lampCount(s))-1; }

export function lotusFed(s) { return (s.matchH&&!!s.route)||s.route==='right' || s.lit===lampMask(s); }
export function canHitHeart(s) {
  return s.polish===true && s.phase==='playing' && lotusFed(s) && s.opening===0;
}

export function newRun({polish=false,shifting=false,flowerRoutes=false,matchH=false}={}) {
  return {
    ...(matchH?matchDefaults():{}),
    ...(polish&&shifting?{shifting:true}:{}),
    ...(flowerRoutes&&polish&&shifting?{flowerRoutes:true,route:null,routeArmed:false}:{}),
    ...(polish?{polish:true,opening:0,seed:null,canPrime:false,receiving:null}:{}),
    phase: 'ready', score: 0, number: 1, modules: [], shield: false,
    lit: 0, bestLit: 0, charged: false, blooms: 0, streak: 0, bestStreak: 0,
    chainTime: 0, bloomTime: 0, saver: true, protection: 0, rampCount: 0, discharges: 0,
    rescueCount: 0, saved: false, hasVine: false, exitingLauncher: false
  };
}
export function leafCount(bits) { return (bits&1)+((bits>>1)&1)+((bits>>2)&1)+((bits>>3)&1)+((bits>>4)&1); }
export function options(s) {
  if (s.phase !== 'choice') return [];
  return s.number === 1 ? ['coil','magnet'] : [s.modules[0]==='coil' ? 'magnet':'coil','vine'];
}
export function choose(s, id) {
  if (!options(s).includes(id)) return null;
  s.modules.push(id);
  s.number++;
  s.hasVine = id === 'vine';
  s.shield = s.hasVine;
  s.phase = 'ready';
  s.saver = true; s.saved = false;
  return {type:'grow', module:id, x:SOCKETS[id].x,y:SOCKETS[id].y};
}
export function fire(s) {
  if (s.phase !== 'ready') return null;
  s.phase = 'playing';
  s.saved = false;
  s.exitingLauncher = true;
  return {type:'launch', x:LAUNCH.x, y:LAUNCH.y};
}
// Advance from fixed physics time, never wall time: pause and background cannot use a save.
export function tick(s, dt, mode) {
  if (s.phase !== 'playing') return;
  if (s.exitingLauncher && mode !== 'launch' && mode !== 'ready') {
    s.exitingLauncher=false;
    if (s.saver) s.protection = SHIELD_TIME;
  }
  if (s.protection>0) {
    s.protection=Math.max(0,s.protection-dt);
    if (!s.protection) s.saver=false;
  }
  if (s.chainTime>0) {
    s.chainTime=Math.max(0,s.chainTime-dt);
    if (s.chainTime===0) s.streak=0;
  }
  s.bloomTime=Math.max(0,s.bloomTime-dt);
  if(s.opening>0)s.opening=Math.max(0,s.opening-dt);
}
// An upstroke can be real even when the rubber sound is on cooldown.
// The solver records its slot among physical contacts. Use it for both live
// play and offline replay; do not count it as another scored or audible hit.
export function scoringOrder(s, contacts, flips) {
  if (!s.polish || !flips.length) return contacts;
  const ordered=contacts.slice();
  for(let i=flips.length-1;i>=0;i--)ordered.splice(flips[i].slot,0,flips[i]);
  return ordered;
}
function clearPowers(s) {
  s.seed=s.receiving=null;s.canPrime=false;
}
function prime(s,source,e,out) {
  if(s.seed||s.charged||lotusFed(s))return;
  s.seed=source;
  out.push({type:'seed',source,x:e.x,y:e.y});
}
function drain(s, out) {
  if(s.flowerRoutes)s.routeArmed=false;
  if(s.polish)clearPowers(s);
  s.charged = false;
  s.chainTime = s.streak = s.bloomTime = 0;
  s.exitingLauncher=false;
  if (s.saver && s.protection>0) {
    s.protection=0;
    s.saver=false; s.saved=true;
    s.phase='ready';
    out.push({type:'save', x:DRAIN.x,y:DRAIN.y});
    return;
  }
  s.saver = false;
  s.protection = 0;
  s.phase = s.number===3 ? 'over' : 'choice';
}
// Mutate a single authoritative run in event order. Return the *extra* presentation
// events only; the consumer also forwards the physical contact to sound/rendering.
export function applyHit(s, e, posts) {
  if(s.matchH)return matchHit(s,e);
  const out=[];
  if (s.phase !== 'playing') return out;
  if (e.type==='launch_feed') {
    // This replaces launch protection for the current ball, not the paid vine.
    s.saver=false;s.protection=0;s.exitingLauncher=false;
    return out;
  }
  if (e.type==='drain') { drain(s,out); return out; }
  if (e.type==='heart' && canHitHeart(s)) {
    clearPowers(s);
    if(s.flowerRoutes){s.route=null;s.routeArmed=false;}
    s.blooms++;s.lit=0;s.bloomTime=LIGHT_TIME;s.score+=3000;
    return [{type:'bloom',x:HEART.x,y:HEART.y,points:3000,heart:true,...(s.shifting?{lampCount:lampCount(s)}:{})}];
  }
  if (s.polish && e.type==='active_flip') {
    if(s.flowerRoutes)s.routeArmed=true;
    s.canPrime=!lotusFed(s) && !s.charged && !s.seed && s.modules.includes('coil');
    if(s.receiving==='vine'){
      s.canPrime=false;
      prime(s,'vine',e,out);
    }
    s.receiving=null;
    return out;
  }
  if (e.type==='vine') {
    if(s.polish&&s.shield){
      s.receiving='vine';
      s.canPrime=false;
    }
    s.shield=false;return out;
  }
  if(s.polish){
    if(e.type==='rail_exit')s.receiving='rail';
    if(e.type==='magnet')s.receiving=e.cradle?'magnet':null;
    if(e.type==='rescue')s.receiving=null;
  }
  if (e.type==='rescue') { s.rescueCount++; return out; }
  if (e.type==='root_return' || e.type==='creek_enter') {
    s.score+=e.type==='root_return'?350:500;
    s.rampCount++;
    return out;
  }
  if (!['bumper','coil','magnet','ramp'].includes(e.type)) return out;
  const total=lampCount(s), full=lampMask(s);
  if (e.type==='bumper' && (!Number.isInteger(e.i)||e.i<0||e.i>=total)) return out;
  const fedBefore=lotusFed(s);
  if(s.flowerRoutes&&!s.route&&e.type==='bumper'){
    // A plunger ricochet can't spend the choice before the player gets a shot.
    if(!s.routeArmed)return out;
    if(!(s.lit&(1<<e.i))){
      const side=flowerSide(posts,e.i);
      if(side){
        s.route=side;
        out.push({type:'route_open',route:side,x:e.x,y:e.y});
      }
    }
  }
  s.streak=s.chainTime>0 ? Math.min(5,s.streak+1) : 1;
  s.chainTime=CHAIN_TIME;
  s.bestStreak=Math.max(s.streak,s.bestStreak);
  let base = 150, discharge = false;
  const before=s.lit, seed=s.seed;
  const gathering=!s.polish||!lotusFed(s);
  const relayEnabled=!s.flowerRoutes||s.route==='left';
  if (e.type==='ramp') {
    if(s.polish)clearPowers(s);
    base=350; s.charged=gathering; s.rampCount++;
  } else if (e.type==='bumper') {
    base=100;
    s.lit|=(1<<e.i);
    if (relayEnabled && (s.charged||seed) && gathering && (!s.shifting || s.lit!==before)) {
      // Pollen transfers on a fresh bud, never a bare calyx. Reward the
      // nearest remaining live bud, not the next index on a shuffled rack.
      if(s.shifting && posts){
        const from=posts[e.i];
        let closest=Infinity,bonus=0;
        for(const p of posts){
          if(s.lit&(1<<p.i))continue;
          const d=(from.x-p.x)**2+(from.y-p.y)**2;
          if(d<closest){closest=d;bonus=1<<p.i;}
        }
        s.lit|=bonus;
      }else{
        // Fixed lamps in the original editions retain circuit order.
        for (let n=1;n<total;n++) {
          const b = 1<<((e.i+n)%total);
          if (!(s.lit & b)) { s.lit|=b; break; }
        }
      }
      discharge=true;
    }
  } else if (e.type==='coil' && s.charged && gathering && relayEnabled) {
    s.lit = full;
    discharge=true;
  } else if (s.polish && e.type==='coil' && s.canPrime) {
    s.canPrime=false;
    prime(s,'coil',e,out);
  }
  const lit=leafCount(s.lit);
  s.bestLit=Math.max(s.bestLit,lit);
  base += (lit-leafCount(before))*250;
  if (discharge) {
    s.charged=false;
    s.discharges++;
    if(!seed) base+=500; // The one-lamp relay is not a full ramp discharge.
    if(s.polish)clearPowers(s);
    // Send only the new lamp bits to the effect; never imply an ignored hit.
    const lamps=s.lit&~before;
    const contact=e.type==='bumper'?e.i:null;
    const bonus=contact===null?lamps:lamps&~(1<<contact);
    out.push({type:'discharge',x:e.x,y:e.y,lamps,source:e.type,...(seed?{seed}:{}),
      ...(s.shifting?{contact,bonus}:{})});
  }
  s.score+=base*s.streak;
  if (s.polish && !fedBefore && lotusFed(s)) {
    clearPowers(s);
    s.opening=HEART.opening;
    out.push({type:'open',x:HEART.x,y:HEART.y});
  } else if (!s.polish && s.lit===full) {
    s.score+=3000;
    s.blooms++;
    s.bloomTime=LIGHT_TIME;
    s.lit=0;
    out.push({type:'bloom',x:547,y:304,points:3000});
  }
  return out;
}
