import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
import { createObserver } from '../src/observe.js';
import { createGuide } from '../src/aim.js';

const right=(at,power=0)=>({power,right:[[at,at+18]]});
const cradle=wait=>({power:0,left:[[0,500]],right:[[0,500],[500+wait,518+wait]]});

test('cradle release: transient separation keeps the cue, early lamp and all 19 late ramp shots match',()=>{
  for(const wait of [44,...Array.from({length:19},(_,i)=>83+i)]){
    const plan={launches:[cradle(wait)]};
    const hints=[];
    const b=replay(plan,{aim:true,observe:true,onStep:({step,hint})=>hints[step]=hint});
    const a=replay(plan);
    assert.equal(a.stats,undefined);
    assert.deepEqual(b.game,a.game);
    assert.deepEqual(b.events,a.events);
    assert.equal(hints[499].copy,true);
    assert.equal(hints[511].band,null);
    assert.equal(hints[499+wait].band,wait===44?'lamp':'ramp','wait '+wait);
    assert.equal(hints[500+wait],null);
    assert.equal(b.stats.shots.length,1);
    assert.equal(b.stats.shots[0].first,wait===44?'bumper1':'ramp');
  }
});

test('a slow turning point on the bat is not a cradle; waiting for the rail still works',()=>{
  for(const [power,turn] of [[.22,376],[.52,346],[.59,343],[.94,305]]){
    const hints=[];
    replay({launches:[{power,left:[[0,600]],right:[[0,600],[644,662]]}]},{
      aim:true,onStep:({step,hint})=>hints[step]=hint
    });
    assert.equal(hints[turn],null);
    assert.equal(hints[599].copy,true);
    assert.equal(hints[643].band,'lamp');
  }
});

test('only two distinct cradles show text, and clearing during release cannot leave a stale mark',()=>{
  const guide=createGuide();
  for(let i=0;i<3;i++){
    replay({launches:[cradle(44)]},{onStep:({step,state})=>{
      const hint=guide.step(state,{right:step<500});
      if(step===499)assert.deepEqual(hint,{band:null,copy:i<2});
      if(step===511)guide.clear();
      if(step===543)assert.equal(hint,null);
    }});
  }
});

test('three real lamps 25 ms apart are three hits, one cluster and one bloom; no cue on fast return',()=>{
  const first=replay({launches:[right(177)]},{observe:true,aim:true,onStep:({hint})=>assert.equal(hint,null)});
  // The first two lamps precede the flip and must not inflate its count.
  assert.deepEqual(first.events.filter(e=>e.type==='bumper').map(e=>e.step),[80,123,222,224,225]);
  assert.deepEqual(first.stats.totals,{shots:1,hits:3,clusters:1,empty:0,blooms:1,discharges:0,saves:0});
  const plan={launches:[right(177),right(251,.125),{power:0}],choices:['coil','vine']};
  const full=replay(plan,{observe:true,aim:true});
  assert.equal(full.game.phase,'over');
  assert.equal(full.stats.totals.discharges,1);
  assert.equal(full.stats.totals.blooms,2);
  assert.equal(full.events.filter(e=>e.type==='vine').length,1);
  const other=replay({launches:[{power:0},right(166)],choices:['magnet']},{observe:true});
  assert.equal(other.stats.shots[0].first,'magnet');
});

test('passive rubber is ignored; a real upswing during its 85 ms audio cooldown is observed exactly once',()=>{
  const passive=replay({launches:[{power:0}]},{observe:true});
  assert.ok(passive.events.some(e=>e.type==='flipper'));
  assert.equal(passive.stats.totals.shots,0);
  const active=replay({launches:[right(184)]},{observe:true});
  assert.deepEqual(active.events.filter(e=>e.type==='flipper'&&e.i===1).map(e=>e.step),[183,193]);
  assert.deepEqual(active.stats.shots.map(e=>e.tick),[184]);
  const miss=replay({launches:[right(165)]},{observe:true});
  assert.equal(miss.stats.totals.empty,1);
});

test('opening protection relaunches the same ball, not the same launch',()=>{
  const run=replay({launches:[{power:.1},right(177)]},{observe:true});
  assert.equal(run.stats.totals.saves,1);
  assert.equal(run.stats.shots[0].ball,1);
  assert.equal(run.stats.shots[0].launch,2);
});

// Observer unit boundaries only. Integration tests above use no injected contacts.
const flip=(slot=0)=>({type:'active_flip',slot,i:1,position:.4});
const hit={type:'ramp'};
test('per-step ordering, 80 ms fixed buckets and the half-open 360-step deadline',()=>{
  const m=createObserver('A');
  m.launch(1);
  m.step([hit,hit],[flip(1)]);
  for(let n=1;n<=359;n++)m.step([9,10,359].includes(n)?[hit]:[],[]);
  assert.equal(m.snapshot().pending,null);
  m.step([hit],[]);
  const row=m.snapshot().shots[0];
  assert.equal(row.hits,4);
  assert.equal(row.clusters,3);
  assert.equal(row.end,360);
  assert.equal(row.reason,'timeout');
  m.step([hit],[flip(),flip(1)]);
  const partial=m.snapshot();
  assert.equal(partial.shots[1].reason,'next');
  assert.equal(partial.shots[1].hits,1);
  assert.equal(partial.pending.hits,0);
  assert.equal(partial.totals.empty,0);
  m.step([{type:'drain'}],[]);
  assert.equal(m.snapshot().totals.empty,1);
});

test('bounded aggregate preserves discarded counts, and a new game is empty',()=>{
  const m=createObserver('B');
  m.launch(1);
  for(let i=0;i<150;i++)m.step([hit],[flip()]);
  m.step([{type:'drain'}],[]);
  const s=m.snapshot();
  assert.equal(s.omitted,22);
  assert.equal(s.shots.length,128);
  assert.equal(s.totals.hits,150);
  assert.equal(createObserver('B').snapshot().totals.shots,0);
});
