import test from 'node:test';
import assert from 'node:assert/strict';
import {createTwins} from '../prototype/twins.js';
test('new player sees a genuine second ball and one physical rescue without needing a trick shot',()=>{
  const a=createTwins(); let sawBoth=false, rescued=0;
  for(let i=0;i<720&&a.phase!=='over';i++){
    const events=a.step();
    if(a.hatchAt>=0&&a.ball.mode==='free'&&a.dew.mode==='free')sawBoth=true;
    for(const e of events.filter(e=>e.type==='rescue'&&e.id!==undefined)){
      rescued++;
      assert.equal(a[e.id?'dew':'ball'].mode,'free');
      assert.ok(a[e.id?'dew':'ball'].vy<0);
    }
  }
  assert.equal(a.hatchAt,144);
  assert.ok(sawBoth);
  assert.equal(rescued,1);
  assert.equal(a.phase,'over');
});
