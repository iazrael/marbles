import test from 'node:test';
import assert from 'node:assert/strict';
import { createPhysics } from '../src/physics.js';
import { SOCKETS,STEP } from '../src/contract.js';
import { createGarden,gardenArt } from '../src/pillar-art.js';

test('mushroom rests for the actual physics exclusion window, including vine rescue and park',()=>{
  const p=createPhysics({polish:true,shifting:true});
  const input={modules:['magnet','vine'],left:true,right:true,shield:true};
  p.launch(0);
  for(let n=0;n<192;n++)p.step(STEP,input);
  assert.equal(p.flowerRest(),0);
  assert.ok(p.step(STEP,input).some(e=>e.type==='magnet'&&e.cradle));
  assert.ok(p.flowerRest()>2.64);
  for(let n=0;n<317;n++)p.step(STEP,input);
  assert.equal(p.state.magnetReady,false);
  assert.ok(p.flowerRest()>0);
  for(let n=0;n<2;n++)p.step(STEP,input);
  assert.equal(p.state.magnetReady,true);
  assert.equal(p.flowerRest(),0);
  let rescued=false;
  for(let n=0;n<900&&!rescued;n++){
    rescued=p.step(STEP,{...input,left:false,right:false}).some(e=>e.type==='vine');
  }
  assert.ok(rescued&&p.flowerRest()>2.64);
  p.park();
  assert.equal(p.flowerRest(),0);
});

test('red mushroom follows real high and cradle events and leaves a cutout for the ball',()=>{
  const field={after(el){this.layer=el;},ownerDocument:{createElement:()=>({
    children:[],style:{},dataset:{},append(el){this.children.push(el);},setAttribute(){}
  })}};
  const garden=createGarden(field,y=>2*y,Object.fromEntries(gardenArt.map(k=>[k,{src:k}])));
  const cup=field.layer.children.find(el=>el.className==='spring-cup');
  const f={time:1,modules:[],ball:{...SOCKETS.magnet,mode:'ready'},lit:0,heartOpen:0,pillars:{posts:[]},flowerRest:0};
  const draw=(events=[])=>{garden.draw(f,2896,events);return Number(cup.dataset.frame);};
  draw();
  assert.ok(cup.hidden);
  f.modules=['magnet'];
  assert.equal(draw(),0);
  assert.equal(cup.dataset.sheet,'borrow-mushroom-motion');
  assert.match(cup.style.maskImage,/50% 50%/);
  f.magnetReady=true;
  assert.equal(draw(),1);
  f.reducedMotion=true;
  assert.equal(draw(),1,'armed low-send silhouette also appears with reduced motion');
  f.reducedMotion=false;
  f.magnetReady=false;
  const height=()=>parseFloat(cup.style.height);
  const sole=()=>parseFloat(cup.style.top)+height()*53/208;
  const restingHeight=height(),restingSole=sole();
  f.ball.mode='free';
  f.ball.y-=45;
  draw();
  assert.ok(height()>restingHeight,'the cap rises to meet the projected rim');
  assert.ok(Math.abs(sole()-restingSole)<1e-8,'approach never moves the foot');
  f.ball.y+=90;
  draw();
  assert.ok(height()<restingHeight);
  assert.ok(Math.abs(sole()-restingSole)<1e-8,'approach never moves the foot');
  assert.ok(cup.style.maskImage);
  for(const cradle of [false,true]){
    f.time+=1;f.flowerRest=2.65;
    const hit={type:'magnet',cradle,x:f.ball.x,y:f.ball.y};
    assert.equal(draw([hit]),cradle?8:2);
    f.time+=.11;
    assert.equal(draw(),cradle?10:5);
    assert.equal(draw(),cradle?10:5,'paused');
    f.time+=.4;
    assert.equal(draw(),12);
    f.flowerRest=0;
    assert.equal(draw(),0);
  }
  f.reducedMotion=true;f.flowerRest=2.65;
  assert.equal(draw([{type:'magnet',cradle:true,...f.ball}]),12);
  f.ball.mode='ready';f.flowerRest=0;
  assert.equal(draw(),0);
  assert.ok(Math.abs(sole()-restingSole)<1e-8);
  f.modules=[];draw();assert.ok(cup.hidden);
});
