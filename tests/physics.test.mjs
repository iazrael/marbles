// Run: node --test tests/physics.test.mjs
// All route tests start parked and use plunger + button inputs only.
// None set a ball position, force a velocity or inject a gameplay event.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhysics } from '../src/physics.js';
import { STEP, LAUNCH, FLIPPERS, SOCKETS, R, DRAIN, BUMPERS } from '../src/contract.js';

const hold = (side,start,duration=18) => (t) => ({[side]: t>=start && t<start+duration});
const groups = [[],['coil'],['magnet'],['coil','magnet'],['coil','vine'],['magnet','vine']];
const eventsOf = hits => hits.map(e=>e.type+(e.i??''));
function ride(power, modules=[], buttons=null, seconds=22) {
  const p=createPhysics(), b=p.state.ball;
  const input={modules,shield:modules.includes('vine')}, hits=[];
  let tick=0, lastX=b.x, lastY=b.y;
  p.launch(power);
  for (;tick<seconds/STEP && b.mode!=='drained';tick++) {
    if (buttons) Object.assign(input,buttons(tick));
    const events=p.step(STEP,input);
    for (const e of events) {
      hits.push({...e,tick});
      if (e.type==='vine') input.shield=false;
    }
    // The fastest lane transit + drawn-plunger offset is < 30 px/step.
    // These checks exercise motion continuously, including mode transitions.
    if (!(Number.isFinite(b.x+b.y+b.vx+b.vy) && b.x>45 && b.x<1063 &&
          b.y>110 && b.y<DRAIN.y+R && Math.hypot(b.x-lastX,b.y-lastY)<32))
      assert.fail(JSON.stringify({power,modules,tick,lastX,lastY,b}));
    lastX=b.x; lastY=b.y;
    if (b.mode==='free') {
      if (b.x>961 || b.y<180 || (b.y>1230 && (b.x<470||b.x>576)))
        assert.fail('Outside the playable rails: '+JSON.stringify({power,modules,tick,b}));
      if (b.y<420) for (const c of BUMPERS)
        if (Math.hypot(b.x-c.x,b.y-c.y)<R+c.r-2)
          assert.fail('Clipped bumper: '+JSON.stringify({power,modules,tick,b,c}));
      const c=SOCKETS.coil;
      if (modules.includes('coil') && Math.hypot(b.x-c.x,b.y-c.y)<R+c.r-2)
        assert.fail('Clipped coil: '+JSON.stringify({power,modules,tick,b}));
    }
  }
  return {p,hits,tick,b};
}

test('park, both paddles, pull, ignored duplicate launch, and reset are deterministic',()=>{
  const p=createPhysics();
  const fresh=JSON.stringify(p.state);
  for (let n=0;n<32;n++) assert.deepEqual(p.step(STEP,{power:1,left:true,right:true}),[]);
  assert.equal(p.state.ball.y,LAUNCH.y+48);
  assert.deepEqual(p.state.angles,FLIPPERS.map(f=>f.up));
  for (let n=0;n<32;n++) p.step(STEP,{left:true});
  assert.deepEqual(p.state.angles,[FLIPPERS[0].up,FLIPPERS[1].rest]);
  p.launch(1);
  const frames=[];
  for(let n=0;n<12;n++) {
    p.step(STEP,{});
    frames.push({...p.state.ball});
    assert.equal(p.state.ball.mode,'launch');
    assert.ok(p.state.ball.x>970);
  }
  assert.ok(frames.every((f,n)=>!n || f.y<frames[n-1].y && f.progress>frames[n-1].progress));
  const frozen=JSON.stringify(p.state);
  p.launch(0); p.step(0,{left:true}); p.step(NaN,{left:true});
  assert.equal(JSON.stringify(p.state),frozen);
  p.park();
  assert.equal(JSON.stringify(p.state),fresh);
  assert.notDeepEqual(ride(0).hits,ride(1).hits);
});

test('timed right shot sweeps all leaves, left bat can hit the opposite leaf',()=>{
  const first=ride(0,[],hold('right',177));
  assert.deepEqual(first.hits,ride(0,[],hold('right',177)).hits);
  const names=eventsOf(first.hits);
  assert.deepEqual(names.slice(names.indexOf('flipper1')+1, names.indexOf('flipper1')+4),
    ['bumper0','bumper1','bumper2']);
  const left=ride(0,[],hold('left',226));
  assert.ok(eventsOf(left.hits.filter(e=>e.tick>=226)).join().startsWith('flipper0,wall,wall,bumper2'));
  assert.ok(!ride(0).hits.some(e=>e.type==='bumper'&&e.i===0));
});

test('ramp can be entered from either paddle; inductor discharges a charged right shot',()=>{
  const high=ride(.125,['coil'],hold('right',251));
  const route=high.hits.filter(e=>e.tick>=251);
  assert.deepEqual(eventsOf(route.slice(0,3)),['flipper1','ramp','coil']);
  assert.ok(route[2].tick-route[1].tick>80);
  assert.equal(route.filter(e=>e.type==='ramp').length,1);
  assert.ok(eventsOf(ride(.0625,[],hold('left',203)).hits).join().includes('flipper0,ramp'));
});

test('press and hold catches; early release aims up, delayed shot can sweep the left ramp',()=>{
  const cradle=ride(0,[],()=>({left:true,right:true}),7);
  assert.equal(cradle.b.mode,'free');
  assert.ok(cradle.b.x>745 && cradle.b.y>950 && Math.hypot(cradle.b.vx,cradle.b.vy)<10);
  assert.ok(!eventsOf(cradle.hits).includes('rescue'));
  const release=wait=>ride(0,[],t=>({
    left:t<500, right:t<500 || (t>=500+wait && t<518+wait)
  }),8).hits.find(e=>e.tick>500 && (e.type==='bumper'||e.type==='ramp'));
  assert.equal(release(44).type,'bumper');
  for(let n=83;n<=101;n++) assert.equal(release(n)?.type,'ramp','missed at '+n);
});

test('a magnet changes the actual route; vine saves once even if input remains armed',()=>{
  const action=hold('right',161);
  const actual=ride(0,['magnet'],action);
  assert.ok(eventsOf(actual.hits).join().includes('magnet,ramp'));
  assert.ok(!eventsOf(ride(0,[],action).hits).includes('magnet'));
  const vine=ride(0,['coil','vine'],()=>({shield:true}));
  assert.equal(vine.hits.filter(e=>e.type==='vine').length,1);
  assert.equal(vine.b.mode,'drained');
  assert.ok(vine.hits.at(-1).tick-vine.hits.find(e=>e.type==='vine').tick>100);
});

test('passive launch sweep: no hidden auto-play, launch trap, missing or duplicated drains',()=>{
  for (const modules of groups) {
    for(let i=0;i<=100;i++) {
      const {p,hits,b,tick}=ride(i/100,modules,null,30);
      const key=modules.join('+')+' @ '+i+'%';
      assert.equal(b.mode,'drained',key);
      assert.ok(tick>100,key);
      assert.equal(hits.filter(e=>e.type==='drain').length,1,key);
      assert.ok(!hits.some(e=>e.type==='rescue'),key);
      assert.equal(hits.at(-1).type,'drain',key);
      assert.ok(Math.abs(b.x-DRAIN.x)<44,key);
      assert.ok(b.y>=DRAIN.y,key);
      p.launch(1);
      for (let n=0;n<5;n++) assert.deepEqual(p.step(STEP,{right:true}),[]);
      assert.equal(b.mode,'drained');
    }
  }
});

test('seeded switch spam, repeated play and release: ball stays in bounds and comes to rest',()=>{
  let seed=104729;
  const random=()=> (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  let left=false,right=false;
  for (const modules of groups) {
    for (let i=0;i<16;i++) {
      const {b,hits}=ride(random(),modules,t=>{
        if (t%11===0) { left=random()>.4; right=random()>.4; }
        return {left:t<1800&&left,right:t<1800&&right};
      },48);
      assert.equal(b.mode,'drained',JSON.stringify({modules,i,b}));
      assert.equal(hits.filter(e=>e.type==='drain').length,1);
    }
  }
});

