import assert from 'node:assert/strict';
import test from 'node:test';
import {createShotEcho} from '../src/shot-echo.js';
test('echo traces a real launch, primes its own hit, rewards only one matched hit',()=>{
 const e=createShotEcho(),hit={type:'bumper',i:2,x:720,y:500};
 e.launch();
 for(let i=0;i<56;i++)e.sample({x:i,y:2,mode:'free'});
 assert.equal(e.hit(hit,350),0);
 assert.equal(e.view().ghost,null);
 e.launch();
 for(let i=0;i<56;i++)e.sample({x:i,y:2,mode:'free'});
 assert.equal(e.view().marks[0].i,2);
 assert.equal(e.hit({...hit,i:0},350),0);
 assert.equal(e.hit(hit,100),1200);
 assert.equal(e.hit(hit,100),0);
 assert.equal(e.view().count,1);
});
