import {STEP,LAUNCH} from '../src/contract.js';
import {createRenderer} from '../src/render.js';
import {createSound} from '../src/audio.js';
import {createSplit} from './attempt.js';
import {glasswork} from './glass.js';

const $=id=>document.getElementById(id);
const stage=$('stage'),canvas=$('field'),table=$('table'),veil=$('veil');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const renderer=await createRenderer(canvas,{polish:true,overlay:glasswork});
const audio=createSound(false);
const held={left:false,right:false},pulse={left:0,right:0},keys=new Map();
let a=createSplit(),phase='ready',oneHand=false,previous=0,time=0,residual=0,events=[];
const readyBall={x:LAUNCH.x,y:LAUNCH.y,mode:'ready',progress:0,vx:0,vy:0};
function draw(dt){
  // A settled bloom replaces the live balls and rail, even if the first
  // pearl was still returning when the second entered the heart.
  const ball=phase==='ready'?readyBall:a.result?{mode:'drained'}:a.ball;
  renderer.render({time,dt,ball,phase,angles:a.angles,...held,power:0,attempt:a,
    companion:a.result?null:a.dew,modules:[],polish:true,lit:a.lit,heartOpen:a.open,
    blooms:Number(!!a.hearts&&!a.result),reducedMotion:reduced.matches},events);
  events=[];
  // Expose only the visible milestones, not a way to alter the solver.
  const milestone=a.result??(a.side!==null?(a.side===0?'left':'right'):a.lit===7?'cracked':'ready');
  if(stage.dataset.glass!==milestone)stage.dataset.glass=milestone;
}
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h)return;
  stage.style.setProperty('--w',w+'px');
  const topUI=Math.max(58,Math.min(83,w*.19))+parseFloat(getComputedStyle(document.querySelector('header')).paddingTop)-3;
  const bottomUI=Math.max(58,Math.min(84,w*.19))+parseFloat(getComputedStyle(veil).paddingBottom)-12;
  const room=Math.max(0,h-w*4/3);
  const outside=Math.max(h-w*1.74,Math.min(room,topUI+bottomUI));
  const top=Math.round(outside*topUI/(topUI+bottomUI));
  stage.style.setProperty('--top',top+'px');stage.style.setProperty('--bottom',Math.round(outside-top)+'px');
  renderer.resize(canvas.clientWidth,canvas.clientHeight,devicePixelRatio);
  draw(0);
}
function input(){
  const values=[...keys.values()];
  for(const side of ['left','right']){
    const next=oneHand?values.length>0:values.includes(side);
    if(held[side]===next)continue;
    held[side]=next;
    if(next)pulse[side]=13; // a complete stroke even on a short touch
    stage.classList.toggle(side+'-down',next);
    $(side).setAttribute('aria-pressed',String(next));
    audio.play({type:next?'flip':'release',i:side==='left'?0:1});
  }
}
function release(id,cancel=false){
  if(!keys.delete(id))return;
  input();
  if(cancel)for(const side of ['left','right'])if(!held[side])pulse[side]=0;
}
function clear(){keys.clear();input();pulse.left=pulse.right=0;}
function mode(next){
  phase=stage.dataset.phase=next;
  veil.hidden=phase==='playing'||phase==='ready';
  table.inert=!veil.hidden;
  previous=0;
}
function start(){
  clear();audio.pause(false);audio.unlock();
  a=createSplit();time=residual=0;mode('playing');
  events=[{type:'reset'},{type:'launch',...LAUNCH}];
  audio.play(events[1]);draw(0);
}
$('launch').onclick=start;

function sheet(pause){
  clear();mode(pause?'paused':'over');
  audio.pause(pause);
  const content=$('content');
  content.replaceChildren();
  const title={pair:'双珠共鸣',solo:'一珠盛放',split:'已击碎灯罩',miss:'还差一拍'};
  const tip={pair:'两颗球都进了机心。换另一盏灯试试？',solo:'另一颗球没留住。再试一次双珠入芯。',split:'接住银球和露珠，再分别把它们打进机心。',miss:'左板亮时点左侧。早拍碎左灯，晚拍碎右灯。'};
  $('heading').textContent=pause?'已暂停':title[a.result];
  function button(id,label,click,primary=false){
    const b=document.createElement('button');b.className=primary?'metal':'dim';
    b.id=id;b.textContent=label;b.onclick=click;content.append(b);return b;
  }
  if(pause){
    button('continue','继续',resume,true);
    const hand=button('hand','',()=>{oneHand=!oneHand;sync();});
    const sound=button('sound','',()=>{audio.setMuted(!audio.muted);sync();});
    function sync(){
      hand.textContent=oneHand?'单手：开':'单手：关';
      sound.textContent=audio.muted?'声音：关':'声音：开';
    }
    sync();
  }else{
    const p=document.createElement('p');p.className='tip';p.textContent=tip[a.result];content.append(p);
  }
  button('retryShot','再试一球',start,!pause);
  if(stage.dataset.threeBall) button('threeBall','三球版',()=>location.assign(stage.dataset.threeBall));
  $('sheet').focus({preventScroll:true});
}
function resume(){mode('playing');audio.pause(false);}
function pause(){if(phase==='playing')sheet(true);}
$('pause').onclick=()=>{
  if(phase==='ready'){
    // Apply the same preferences before launching, without starting the clock.
    sheet(true);
    $('continue').onclick=()=>{mode('ready');audio.pause(false);draw(0);};
    $('retryShot').remove();
  }else pause();
};
for(const side of ['left','right']){
  const b=$(side);
  b.onpointerdown=e=>{
    if(phase!=='playing'||e.button!==0)return;
    e.preventDefault();audio.unlock();
    try{b.setPointerCapture(e.pointerId);}catch{}
    keys.set(e.pointerId,side);input();
  };
  b.onlostpointercapture=e=>release(e.pointerId,true);
  b.oncontextmenu=e=>e.preventDefault();
}
addEventListener('pointerup',e=>release(e.pointerId));
addEventListener('pointercancel',e=>release(e.pointerId,true));
const map={ArrowLeft:'left',ArrowRight:'right',KeyA:'left',KeyD:'right'};
addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey)return;
  if(['Escape','KeyP'].includes(e.code)){
    if(phase==='paused')$('continue').click();else pause();
    return;
  }
  if(e.code==='Space'&&(phase==='over'||phase==='ready')&&document.activeElement!==$('pause')){
    e.preventDefault();start();
  }else if(phase==='playing'&&map[e.code]){
    e.preventDefault();keys.set(e.code,map[e.code]);input();
  }
});
addEventListener('keyup',e=>release(e.code));
addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
function loop(stamp){
  const dt=previous?Math.max(0,Math.min(.065,(stamp-previous)/1000)):0;
  previous=stamp;
  if(phase==='playing'&&!document.hidden){
    residual+=dt;
    let advanced=0;
    for(let i=0;i<8;i++){
      const step=a.focus?STEP/.4:STEP;
      if(residual+1e-10<step)break;
      residual-=step;advanced+=STEP;
      const hits=a.step({left:held.left||pulse.left>0,right:held.right||pulse.right>0});
      for(const side of ['left','right'])if(pulse[side])pulse[side]--;
      for(const e of hits){
        if(e.type==='active_flip')continue;
        if(e.type==='crack'||e.type==='split'){
          audio.play({...e,type:e.type==='crack'?'tap':'discharge'});
        }else{events.push(e);audio.play(e);}
      }
      if(a.phase==='over')break;
    }
    time+=advanced;
    audio.update(a.ball.mode==='drained'?a.dew:a.ball,0,a.result?'over':'playing');
    draw(advanced);
    if(a.phase==='over')sheet(false);
  }
  requestAnimationFrame(loop);
}
mode('ready');resize();$('boot').hidden=true;
new ResizeObserver(resize).observe(stage);
visualViewport?.addEventListener('resize',resize);
requestAnimationFrame(loop);
