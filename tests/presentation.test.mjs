import test from 'node:test';
import assert from 'node:assert/strict';
import {createBallPresentation,renderDensity} from '../src/presentation.js';
import {createTrace} from '../src/game-log.js';
import {STEP} from '../src/contract.js';

test('the same close-spaced display times get even presentation steps, not alternating solver steps',()=>{
  const b={x:0,y:120,vx:1200,vy:0,mode:'free'};
  const presentation=createBallPresentation();
  // 80 Hz presents after two, one, two, one ticks at 120 Hz. Without
  // interpolation this would look like alternating ten/twenty-pixel jumps.
  const actual=[];
  let residual=0;
  for(let i=0;i<5;i++){
    residual+=1/80;
    while(residual>=STEP){
      presentation.capture(b);
      b.x+=10;
      residual-=STEP;
    }
    const displayed=presentation.sample(b,residual);
    actual.push(displayed.x);
    assert.notEqual(displayed,b);
    assert.equal(b.x%10,0);
  }
  for(let i=1;i<actual.length;i++)assert.ok(Math.abs(actual[i]-actual[i-1]-15)<1e-9);
  presentation.capture(b);
  b.mode='return';b.x=265;
  assert.equal(presentation.sample(b,.003),b,'never smear a mode transition');
  presentation.reset();
  assert.equal(presentation.sample(b,0),b);
});

test('retina fill budget is limited on the narrow garden, not on the archives',()=>{
  assert.equal(renderDensity(393,3,true),2.25);
  assert.equal(renderDensity(393,3,false),3);
  assert.equal(renderDensity(393,2,true),2);
  assert.equal(renderDensity(600,3,true),2.2);
});

test('display timing is optional and caps slow-frame evidence separately from replay commands',()=>{
  const t=createTrace({practice:false});
  t.action('launch',.2,1);
  t.begin({left:false,right:false,power:0});
  t.frame(0,24,5,1,'playing');
  assert.equal(t.snapshot('playing').display,undefined);
  t.frame(15.9,1,3,2,'playing');
  for(let i=0;i<100;i++)t.frame(50+i,2,15,7,'playing');
  const {display,commands}=t.snapshot('playing');
  assert.equal(display.frames,101);
  assert.equal(display.over25,100);
  assert.equal(display.over50,100);
  assert.equal(display.maxGapMs,149);
  assert.equal(display.maxWorkMs,17);
  assert.equal(display.dropped,20);
  assert.equal(display.slow.length,80);
  assert.deepEqual(display.slow[0],[0,70,2,15,7,'playing']);
  assert.deepEqual(commands,[[0,'launch',.2,1]]);
});
