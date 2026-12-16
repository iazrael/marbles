import test from 'node:test';
import assert from 'node:assert/strict';
import { createPillars } from '../src/pillars.js';
import { createGarden, gardenArt, lotusFrame } from '../src/pillar-art.js';
import { HEART } from '../src/contract.js';

const frame={time:3.25,phase:'playing',reducedMotion:false,heartOpen:0};

test('only the final opening tick reveals the playable white lotus; a hit makes petals fall first',()=>{
  const rack=createPillars(17);
  const art=(heartOpen=0,reducedMotion=false)=>lotusFrame(heartOpen,rack.state.motion,reducedMotion);
  assert.equal(art(),null);
  assert.equal(art(.1),null,'first water disturbance');
  for(const progress of [.24,.39,.64,.94,.999999]){
    const [name,index]=art(progress);
    assert.equal(name,'lotus-rise');
    assert.ok(index>=1&&index<15);
    assert.equal(art(progress,true),null);
  }
  assert.deepEqual(art(1),['lotus-rise',15]);
  assert.deepEqual(art(1,true),art(1));
  rack.onEvent({type:'bloom',heart:true,lampCount:3});
  assert.deepEqual(art(),['lotus-fall',1]);
  rack.advance(.15,{mode:'return'});
  assert.deepEqual(art(),['lotus-fall',9]);
  assert.deepEqual(art(0,true),['lotus-fall',10]);
  rack.advance(.12,{mode:'return'});
  assert.equal(art(),null);
  assert.equal(rack.state.posts.length,0);
  rack.advance(.14,{mode:'return'});
  assert.equal(rack.state.posts.length,3);
});

function mockElement(){
  return {style:{},dataset:{},children:[],append(el){this.children.push(el);},setAttribute(){}};
}

test('DOM sheets follow projected positions, protect the ball and preserve progress through a quick second strike',()=>{
  const field={after(el){this.sibling=el;},ownerDocument:{createElement:mockElement}};
  const Y=y=>y+25;
  const garden=createGarden(field,Y,Object.fromEntries(gardenArt.map(id=>[id,{src:id}])));
  const [water,lotus,a,b,c,d]=field.sibling.children;
  const husks=field.sibling.children.filter(el=>el.className==='husk');
  const rack=createPillars(17);
  const f={...frame,ball:{...HEART,mode:'free'},pillars:rack.state,lit:0};
  const draw=()=>garden.draw(f,1473);
  draw();
  assert.equal(lotus.hidden,true);
  assert.equal(water.dataset.art,'heart-bloom');
  assert.ok(Number.parseFloat(water.style.width)*10.86<200);
  assert.equal(parseFloat(water.style.top),100*(HEART.y+25)/1473);
  assert.ok([a,b,c].every(el=>!el.hidden&&el.dataset.frame==='0'));
  f.lit=7;f.heartOpen=1;draw();
  assert.ok(lotus.style.maskImage.includes('50% 50%'));
  assert.equal(lotus.dataset.frame,'15');
  f.ball.mode='drained';f.time+=.4;draw();
  assert.equal(lotus.style.maskImage,'');
  assert.equal(b.dataset.frame,'15');
  // The next rack has one more post. A ball can strike a surviving one
  // while the previous target is still shedding petals.
  const bloom=lampCount=>rack.onEvent({type:'bloom',heart:true,lampCount});
  bloom(3);f.heartOpen=f.lit=0;draw();
  assert.ok([a,b,c].every(el=>el.hidden));
  assert.equal(husks.filter(el=>!el.hidden).length,3);
  rack.advance(.18,f.ball);draw();
  assert.ok(husks.slice(0,3).every(el=>el.dataset.frame==='15'&&el.style.opacity>.5));
  rack.advance(.14,f.ball);draw();
  assert.ok(lotus.hidden&&husks[0].style.opacity<.5);
  rack.advance(.09,f.ball);draw();
  assert.ok(husks.every(el=>el.hidden));
  f.lit=7;f.time+=1;f.heartOpen=1;draw();
  bloom(4);f.heartOpen=f.lit=0;draw();
  assert.ok([a,b,c].every(el=>!el.hidden&&el.dataset.frame==='0'));
  assert.ok(d.hidden);
  rack.advance(.058,f.ball);f.time+=.058;f.lit=4;draw();
  assert.equal(lotus.dataset.art,'lotus-fall');
  assert.equal(c.dataset.frame,'1');
  rack.advance(.36,f.ball);f.time+=.36;draw();
  assert.ok(!d.hidden);
  assert.equal(c.dataset.frame,'15');
  assert.equal(d.dataset.frame,'0');
  f.pillars=null;draw();
  assert.ok(field.sibling.hidden);
});

test('launch sheet alone shows every hittable flower and full lotus while secondary requests stall',()=>{
  const field={after(el){this.sibling=el;},ownerDocument:{createElement:mockElement}};
  const images={'garden-core':{src:'launch.webp'}};
  const garden=createGarden(field,y=>y,images);
  const [water,lotus,a,b]=field.sibling.children;
  const f={...frame,ball:{...HEART,mode:'free'},pillars:createPillars(17).state,lit:1};
  const draw=()=>garden.draw(f,1448);
  draw();
  assert.equal(a.style.backgroundPosition,'100% 0%');
  assert.equal(b.style.backgroundPosition,'0% 0%');
  assert.equal(water.style.backgroundPosition,'0% 100%');
  f.lit=7;f.heartOpen=.7;draw();
  assert.equal(lotus.hidden,true);
  f.heartOpen=1;draw();
  assert.equal(lotus.style.backgroundPosition,'100% 100%');
  assert.ok(!lotus.hidden);
  assert.ok(lotus.style.maskImage.includes('50% 50%'));
  images['lotus-rise']={src:'rise.webp'};
  images['garden-flower']={src:'flowers.webp'};
  draw();
  assert.equal(lotus.style.backgroundImage,'url("rise.webp")');
  assert.equal(a.style.backgroundImage,'url("flowers.webp")');
  assert.equal(a.style.backgroundSize,'400% 400%');
});

test('relay visibly travels before remote petals and lotus; no stale motion when the ball wins the race',()=>{
  const field={after(el){this.sibling=el;},ownerDocument:{createElement:mockElement}};
  const ids=[...gardenArt,'pollen-dust','pollen-hit'];
  const garden=createGarden(field,y=>y,Object.fromEntries(ids.map(id=>[id,{src:id}])));
  const all=kind=>field.sibling.children.filter(el=>el.className===kind);
  const [a,b,c]=all('flower'),[lotus]=all('lotus'),flights=all('pollen-flight');
  const f={...frame,time:0,ball:{...HEART,mode:'free'},pillars:createPillars().state,lit:4};
  const draw=(...events)=>garden.draw(f,1448,events);
  const relay={type:'discharge',source:'bumper',contact:0,bonus:2,lamps:3};
  draw();
  f.time=1;f.lit=7;
  draw(relay,{type:'open'});
  assert.equal(a.dataset.frame,'1');
  assert.equal(b.dataset.frame,'0');
  assert.equal(c.dataset.frame,'15');
  assert.ok(Math.abs(parseFloat(flights[1].style.left)-parseFloat(a.style.left))<1e-6);
  const wait=()=>{
    f.time=1.1;f.heartOpen=.1/HEART.opening;draw();
    assert.equal(b.dataset.frame,'0');
    assert.ok(!flights[1].hidden&&lotus.hidden);
  };
  wait();
  f.time=1.21;f.heartOpen=.21/HEART.opening;draw();
  assert.notEqual(b.dataset.frame,'0');
  assert.ok(flights.every(el=>el.hidden)&&!lotus.hidden);
  f.time=1.32;f.heartOpen=1;draw();
  assert.equal(lotus.dataset.frame,'15');
  for(const sameFrame of [false,true]){
    garden.reset();f.time=0;f.lit=f.heartOpen=0;draw();
    f.time=1;f.lit=3;
    const realHit={type:'bumper',i:1,spent:true};
    if(sameFrame)draw(relay,realHit);
    else{draw(relay);wait();draw(realHit);}
    assert.ok(flights.every(el=>el.hidden));
    assert.equal(b.dataset.frame,'1');
    f.time+=.27;draw();
    assert.equal(b.dataset.frame,'15');
  }
  for(const reduced of [false,true]){
    f.lit=0;f.heartOpen=0;f.reducedMotion=reduced;
    draw({type:'bloom'});
    f.lit=3;f.time+=.01;draw(relay);
    assert.equal(flights[1].hidden,reduced);
    if(reduced){
      assert.equal(b.dataset.frame,'15');
      assert.equal(all('pollen-spray')[1].dataset.frame,'7');
    }
    f.lit=0;draw({type:'bloom'});
    assert.ok(flights.every(el=>el.hidden));
    assert.ok(all('pollen-spray').every(el=>el.hidden));
    assert.equal(b.dataset.frame,'0');
  }
});
