import { createPhysics } from './physics.js';
import { createRenderer } from './render.js';
import { createSound } from './audio.js';
import { HEART,STEP } from './contract.js';

const $=id=>document.getElementById(id);
const stage=$('stage'), canvas=$('field');
const audio=createSound(false,true);
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const p=createPhysics({polish:true,shifting:true,relay:true,layoutSeed:17});
// This practice scene intentionally starts with a clear practice lane
// and no visible calyx targets or modifiers, lives, save data or score carry-over.
let phase='ready', paused=false, last=0, accum=0, elapsed=0, time=0, opening=0, bloom=0;
let effects=[], cue=false;
const held=[false,false],pulse=[0,0];
let shotAt=null, shotDir=null, lastMessage='先左后右，看球落到挡板再点';
const renderer=await createRenderer(canvas,{polish:true,shifting:true});
const windowFor={left:[.105,.43],right:[.085,.30]};
const labels={left:'左挡板 · 打上坡道',ramp:'沿坡道回到右侧',right:'右挡板 · 打向白荷'};

function resize(){
 const w=stage.clientWidth,h=stage.clientHeight;
 const margin=Math.min(84,w*.19);
 const outside=Math.max(h-w*1.74,Math.min(Math.max(0,h-w*4/3),margin*2));
 stage.style.setProperty('--w',w+'px');
 stage.style.setProperty('--top',Math.round(outside/2)+'px');
 stage.style.setProperty('--bottom',Math.round(outside-outside/2)+'px');
 renderer.resize(canvas.clientWidth,canvas.clientHeight,Math.min(devicePixelRatio||1,3));
}

function set(next){
 phase=next;elapsed=0;shotAt=null;shotDir=null;
 stage.dataset.relay=next;
 stage.dataset.phase=['ready','miss','won'].includes(next)?'ready':'playing';
 $('launchText').textContent=next==='ready'?'开始接球':next==='won'?'再来一组':'马上重试';
 $('releaseHint').textContent=lastMessage;
 $('chain').textContent=labels[next]??'';
 $('coach').textContent='';
 $('goal').textContent='';
 if(next==='won')$('score').textContent='003 000';
}
function start(){
 audio.unlock();
 p.park();held.fill(false);pulse.fill(0);accum=bloom=opening=0;paused=false;effects=[];
 $('score').textContent='000 000';
 p.releaseAt(298,936,0,310);
 set('left');
}
function lose(side){
 const desc=side===0?'左':'右';
 lastMessage=shotDir!==null&&shotDir!==side?'试试'+desc+'挡板'
   :shotAt===null?'球落下时，点'+desc+'挡板'
   :shotAt<(windowFor[phase]?.[0]??.1)?'早了，等球再落低一点':'晚了，趁球还在挡板上方点';
 set('miss');held.fill(false);pulse.fill(0);
}
function input(i,on){
 if(paused)return;
 if(on){
  audio.unlock();
  if(!held[i]){
   pulse[i]=10;
   if(phase==='left'||phase==='right'){shotAt=elapsed;shotDir=i;}
  }
 }
 held[i]=on;
}
for(const [i,name] of ['left','right'].entries()){
 const b=$(name);
 b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input(i,true);});
 b.addEventListener('pointerup',()=>input(i,false));
 b.addEventListener('pointercancel',()=>input(i,false));
 b.addEventListener('lostpointercapture',()=>input(i,false));
 b.addEventListener('click',e=>{if(!e.detail)input(i,true),held[i]=false;});
}
window.addEventListener('keydown',e=>{
 const i=['ArrowLeft','a','A'].includes(e.key)?0:['ArrowRight','d','D'].includes(e.key)?1:-1;
 if(i>=0){e.preventDefault();input(i,true);}
});
window.addEventListener('keyup',e=>{
 const i=['ArrowLeft','a','A'].includes(e.key)?0:['ArrowRight','d','D'].includes(e.key)?1:-1;
 if(i>=0)input(i,false);
});
function pause(on){
 paused=on;held.fill(false);pulse.fill(0);accum=0;
 audio.pause(on);$('veil').hidden=!on;
 if(!on)return;
 $('heading').textContent='两杆接力';
 $('seal').textContent='雨林石潭 · 试玩 F';
 $('content').innerHTML='<button class="metal" id="continueRelay">继续</button><button class="dim" id="restartRelay">重新开球</button>';
 $('continueRelay').onclick=()=>pause(false);
 $('restartRelay').onclick=()=>{pause(false);start();};
}
$('pause').onclick=()=>pause(!paused);
$('launch').onclick=start;
window.addEventListener('blur',()=>{held.fill(false);pulse.fill(0);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&['left','ramp','right'].includes(phase))pause(true);});
function step(){
 elapsed+=STEP;
 const previous=p.state.ball.mode, before=phase;
 const [early,late]=windowFor[phase]||[Infinity,Infinity];
 const relayAim=shotAt!==null&&shotAt>=early&&shotAt<=late&&shotDir===(phase==='left'?0:1);
 const hits=p.step(STEP,{left:held[0]||pulse[0]>0,right:held[1]||pulse[1]>0,lit:7,heart:phase==='right',relayAim});
 for(let i=0;i<2;i++)pulse[i]=Math.max(0,pulse[i]-1);
 for(const e of hits){
  effects.push(e);audio.play(e);
  if(before==='left'&&e.type==='ramp'){opening=0.001;set('ramp');}
  if(before==='right'&&e.type==='heart'){
   bloom=.7;
   const fx={type:'bloom',x:HEART.x,y:HEART.y,heart:true,points:3000,strength:1};
   effects.push(fx);audio.play(fx);
   lastMessage='两杆命中 · 白荷盛放';set('won');
  }
 }
 const b=p.state.ball;
 if(phase==='ramp'&&previous==='ramp'&&b.mode==='free')set('right');
 if(phase==='left'&&(elapsed>1.25||b.mode==='drained'))lose(0);
 if(phase==='right'&&(elapsed>1.45||b.mode==='drained'))lose(1);
 cue=!!windowFor[phase]&&elapsed>=windowFor[phase][0]&&elapsed<=windowFor[phase][1]&&b.vy>0;
 stage.dataset.cue=cue?(phase==='left'?'left':'right'):'off';
}
function loop(stamp){
 const dt=last?Math.min(.035,(stamp-last)/1000):0;last=stamp;
 if(!paused){
  time+=dt;
  if(opening)opening=Math.min(1,opening+dt/.32);
  if(bloom)bloom=Math.max(0,bloom-dt);
  if(['left','ramp','right'].includes(phase)){
   accum+=dt;
   while(accum>=STEP&&['left','ramp','right'].includes(phase)){accum-=STEP;step();}
  }else if(phase==='won'&&bloom){
   p.step(Math.min(STEP,dt),{heart:false});
  }
  const board=p.state.ball;
  const ball=phase==='miss'?{...board,mode:'drained'}
    :phase==='ready'?{...board,x:298,y:936,mode:'free'}:board;
  renderer.render({time,dt,phase:stage.dataset.phase,ball,angles:p.state.angles,pillars:{...p.state.pillars,posts:[]},relayCue:cue?phase:null,
   left:held[0],right:held[1],polish:true,modules:[],power:0,lit:7,lampCount:3,blooms:phase==='won'?1:0,
   heartOpen:phase==='won'?1:opening,reducedMotion},effects);
  effects=[];audio.update(ball,0,stage.dataset.phase);
 }
 requestAnimationFrame(loop);
}
$('buildMode').textContent='F · 两杆';
$('buildVersion').textContent='试玩';
$('balls').hidden=true;
stage.setAttribute('data-botanical-props','');
set('ready');resize();
new ResizeObserver(resize).observe(stage);
$('boot').hidden=true;
requestAnimationFrame(loop);
