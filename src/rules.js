import { DRAIN, HEART, LAUNCH, SOCKETS } from './contract.js';

export const PARTS = Object.freeze({
  coil: { name: '引雷柱', place: '右上', effect: '带电撞柱，一次点亮三灯', hint: '左坡充电，再撞右上引雷柱' },
  magnet: { name: '磁花', place: '右下', effect: '吸住来球，弹向左侧坡道', hint: '撞右下磁花，借力上左坡' },
  vine: { name: '救球藤', place: '漏口', effect: '接住一次漏球，送回台面', hint: '漏口的藤蔓可救一次球' },
});
const SHIELD_TIME = 3;
const CHAIN_TIME = 2.5;
const LIGHT_TIME = .92;

export const POLISHED_PARTS = {
  coil: {...PARTS.coil, effect:'带电撞柱，点亮所有灯'},
  magnet: {...PARTS.magnet, effect:'向左弹球，吸回擦坡球', hint:'朝左坡打，磁花能接住擦边球'},
  vine: {...PARTS.vine, effect:'救球一次，送回右板', hint:'救球藤回送时，按住右板接球'},
};

export function canHitHeart(s) {
  return s.polish===true && s.phase==='playing' && s.lit===7 && s.opening===0;
}

export function newRun({polish=false}={}) {
  return {
    ...(polish?{polish:true,opening:0}:{}),
    phase: 'ready', score: 0, number: 1, modules: [], shield: false,
    lit: 0, bestLit: 0, charged: false, blooms: 0, streak: 0, bestStreak: 0,
    chainTime: 0, bloomTime: 0, saver: true, protection: 0, rampCount: 0, discharges: 0,
    rescueCount: 0, saved: false, hasVine: false, exitingLauncher: false
  };
}
export function leafCount(bits) { return (bits&1)+((bits>>1)&1)+((bits>>2)&1); }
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
function drain(s, out) {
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
export function applyHit(s, e) {
  const out=[];
  if (s.phase !== 'playing') return out;
  if (e.type==='drain') { drain(s,out); return out; }
  if (e.type==='heart' && canHitHeart(s)) {
    s.blooms++;s.lit=0;s.bloomTime=LIGHT_TIME;s.score+=3000;
    return [{type:'bloom',x:HEART.x,y:HEART.y,points:3000,heart:true}];
  }
  if (e.type==='vine') { s.shield=false; return out; }
  if (e.type==='rescue') { s.rescueCount++; return out; }
  if (!['bumper','coil','magnet','ramp'].includes(e.type)) return out;
  if (e.type==='bumper' && ![0,1,2].includes(e.i)) return out;
  s.streak=s.chainTime>0 ? Math.min(5,s.streak+1) : 1;
  s.chainTime=CHAIN_TIME;
  s.bestStreak=Math.max(s.streak,s.bestStreak);
  let base = 150, discharge = false;
  const before=s.lit;
  const gathering=!s.polish||before!==7;
  if (e.type==='ramp') {
    base=350; s.charged=gathering; s.rampCount++;
  } else if (e.type==='bumper') {
    base=100;
    s.lit|=(1<<e.i);
    if (s.charged && gathering) {
      // Neighbour clockwise, skipping anything already lit. The pulse is a bonus,
      // not an extra bumper contact or combo step.
      for (const n of [1,2]) {
        const b = 1<<((e.i+n)%3);
        if (!(s.lit & b)) { s.lit|=b; break; }
      }
      discharge=true;
    }
  } else if (e.type==='coil' && s.charged && gathering) {
    s.lit = 7;
    discharge=true;
  }
  const lit=leafCount(s.lit);
  s.bestLit=Math.max(s.bestLit,lit);
  base += (lit-leafCount(before))*250;
  if (discharge) {
    s.charged=false;
    s.discharges++;
    base+=500;
    // Send only the new lamp bits to the effect; never imply an ignored hit.
    out.push({type:'discharge',x:e.x,y:e.y,lamps:s.lit&~before,source:e.type});
  }
  s.score+=base*s.streak;
  if (s.polish && before!==7 && s.lit===7) {
    s.opening=HEART.opening;
    out.push({type:'open',x:HEART.x,y:HEART.y});
  } else if (!s.polish && s.lit===7) {
    s.score+=3000;
    s.blooms++;
    s.bloomTime=LIGHT_TIME;
    s.lit=0;
    out.push({type:'bloom',x:547,y:304,points:3000});
  }
  return out;
}
