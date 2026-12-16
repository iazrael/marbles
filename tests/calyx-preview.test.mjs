import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../scripts/replay.mjs';

const launch={launches:[{power:0}]};
function trail(softCalyx,shifting=true){
  const frames=[], contacts=[];
  const result=replay(launch,{polish:true,shifting,layoutSeed:1400,softCalyx,
    onStep:({step,state:{ball},contacts:events})=>{
      frames.push([ball.x,ball.y,ball.vx,ball.vy,ball.mode]);
      for(const e of events)if(e.type==='bumper'){
        const dx=e.x-(e.post?.x??0),dy=e.y-(e.post?.y??0);
        contacts.push({step,slot:e.i,spent:e.spent,
          speed:(ball.vx*dx+ball.vy*dy)/Math.hypot(dx,dy)});
      }
    }});
  return {...result,frames,contacts};
}

test('same tap breaks the same bud, then the already-open bud gives a softer reflection',()=>{
  const old=trail(false), soft=trail(true);
  assert.deepEqual(soft.frames.slice(0,123),old.frames.slice(0,123));
  assert.deepEqual(soft.contacts.slice(0,1),old.contacts.slice(0,1));
  const [a,b]=[old.contacts[1],soft.contacts[1]];
  assert.equal(a.step,b.step);
  assert.equal(a.slot,b.slot);
  assert.equal(b.spent,true);
  assert.ok(b.speed>0&&b.speed<a.speed*.7,[a,b]);
  assert.equal(soft.game.bestLit,old.game.bestLit);
});

test('classic fixed lights ignore the preview switch',()=>{
  assert.deepEqual(trail(true,false),trail(false,false));
});
