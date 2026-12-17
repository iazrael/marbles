import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../scripts/replay.mjs';
const opts={cashout:true,polish:true,shifting:true,gardenRacks:true,openingFeed:true,layoutSeed:17};
test('cashout can pay 750 and physically return the first marble',()=>{
 const r=replay({launches:[{power:.15}]},opts);
 assert.equal(r.game.score,750);
 assert.ok(r.events.some(e=>e.type==='bloom'&&e.points===750));
 assert.ok(r.events.some(e=>e.type==='rail_exit'));
});
test('unbanked petals are lost on the first drain without spending a marble',()=>{
 const r=replay({launches:[{power:0}]},opts);
 assert.equal(r.game.score,0);
 assert.equal(r.game.pot,0);
 assert.deepEqual(r.game.cashResult,{lost:250});
 assert.equal(r.game.phase,'ready');
 assert.equal(r.game.number,1);
});
