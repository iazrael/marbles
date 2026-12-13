// Whole-run balance: exercise the release gesture, both growth decisions,
// saver, vine and final drain together. No state injection and no score gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import { newRun, fire, tick, applyHit, choose } from '../src/rules.js';

function passiveRun(power, upgrades) {
  const physics=createPhysics(), game=newRun();
  // Three balls and at most one opening protection per ball.
  for (let launch=0; launch<6 && game.phase!=='over'; launch++) {
    if (game.phase==='choice') assert.ok(choose(game,upgrades[game.number-1]));
    physics.park();
    physics.step(STEP,{power});
    assert.ok(fire(game));
    physics.launch(power);
    for (let n=0; n<30/STEP && game.phase==='playing'; n++) {
      const hits=physics.step(STEP,{modules:game.modules,shield:game.shield&&!game.saver});
      tick(game,STEP,physics.state.ball.mode);
      for (const hit of hits) applyHit(game,hit);
    }
    assert.notEqual(game.phase,'playing');
  }
  assert.equal(game.phase,'over');
  assert.deepEqual(game.modules,upgrades);
  return game.blooms;
}

test('a full pull is not a free bloom; unflipped wins remain rare across growth paths',()=>{
  for (const branch of [['coil','vine'],['magnet','vine'],['coil','magnet'],['magnet','coil']]) {
    const wins=[];
    for (let force=0; force<=100; force++)
      if (passiveRun(force/100,branch)) wins.push(force);
    const note=branch.join(' → ')+': '+JSON.stringify(wins);
    assert.ok(!wins.includes(100),note);
    assert.ok(wins.length<=5,note);
  }
});
