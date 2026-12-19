import { createTwoLeaf } from './two-leaf.js';
import { HEART, STEP } from './contract.js';
import { PARTS, POLISHED_PARTS, canHitHeart, lotusFed, lampCount, lampMask, newRun, choose, fire, tick, applyHit, scoringOrder, leafCount, options } from './rules.js';
import { createPhysics } from './physics.js';
import { canPractice, createLastShot, practiceGardenFrame } from './last-shot.js';
import { createGuide, createTutor } from './aim.js';
import { createObserver } from './observe.js';
import { addLogExport, createJournal, createTrace } from './game-log.js';
import { createSound } from './audio.js';
import { createBallPresentation } from './presentation.js';

const matchH=document.body.hasAttribute('data-match-h');
const flowerRoutes=document.body.hasAttribute('data-flower-routes')&&new URLSearchParams(location.search).get('classic')!=='1';
const $=id=>document.getElementById(id);
const stage=$('stage'), table=$('table'), canvas=$('field'), sheet=$('sheet'), veil=$('veil'), content=$('content');
const launch=$('launch'), feedback=$('feedback'), pause=$('pause'), keys=new Map();
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)');
const stored=(key,fallback)=>{try{return localStorage.getItem((matchH?'wild.pinball.h.':flowerRoutes?'wild.pinball.flower-route.':'wild.pinball.')+key)??fallback;}catch{return fallback;}};
function write(key,v){try{localStorage.setItem((matchH?'wild.pinball.h.':flowerRoutes?'wild.pinball.flower-route.':'wild.pinball.')+key,String(v));}catch{/* Private storage disabled. */}}
const digits=n=>String(Math.trunc(n)).padStart(6,'0').replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const put=(id,value)=>{ const e=$(id); if (e.textContent!==value) e.textContent=value; };
const params=new URLSearchParams(location.search);
const polish=params.get('classic')!=='1';
const shifting=polish&&document.body.hasAttribute('data-shifting-pillars');
const venue=shifting?'雨林石潭':'雨后温室';
const victory=shifting?'白荷盛放':'温室盛放';
const leafPreview=shifting&&params.get('leaves')==='1';
stage.toggleAttribute('data-botanical-props',shifting);
const aim=flowerRoutes?false:polish?params.get('aim')!=='0':params.get('aim')==='1';
const observe=params.get('observe')==='1';
const parts=polish?POLISHED_PARTS:PARTS;
const bestKey=polish?'best.heart':'best';
const best=Number(stored(bestKey,0));
let record=Number.isSafeInteger(best)&&best>=0 ? best:0;
let oneHand=stored('oneHand','0')==='1';
const audio=createSound(stored('muted','0')==='1',shifting);

const buildMode=$('buildMode');
buildMode.textContent=(shifting?'白荷':polish?'机心':'经典')+(aim?(observe?'·教+录':'·教学'):observe?'·记录':'');
buildMode.title=(shifting?'雨林白荷':polish?'温室机心':'经典')+' · 教学'+(aim?'开':'关')+(shifting?' · 对局记录仅存本机':' · 记录'+(observe?'开':'关'));
buildMode.toggleAttribute('data-preview',aim||observe||leafPreview);
if(leafPreview)buildMode.textContent='双叶试';
if(matchH)buildMode.textContent='花路三球 H';else if(flowerRoutes)buildMode.textContent='花路试';

const journal=shifting?createJournal(undefined,matchH?'wild.pinball.h.log.v1.':flowerRoutes?'wild.pinball.flower-route.log.v1.':undefined):null;
const presentation=shifting?createBallPresentation():null;
let trace,regularTrace;
function newTrace(options){
  const version=$('buildVersion');
  return shifting?createTrace({
    id:Date.now()+(options.practice?'-p':'-g'),
    build:version.dataset.build??'local',version:version.textContent,
    oneHand,aim,observe,...(matchH?{matchH:true}:{}),...(flowerRoutes?{flowerRoutes:true}:{}),...options,
  }):null;
}
function checkpoint(){
  if(!trace)return;
  const current=trace;
  const save=()=>{if(trace===current&&phase()==='playing')journal.save(trace,'playing');};
  if(window.requestIdleCallback)window.requestIdleCallback(save,{timeout:2000});
  else setTimeout(save,0);
}
function newPhysics(){
  const layoutSeed=shifting?Math.floor(Math.random()*4294967296):undefined;
  trace=regularTrace=newTrace({layoutSeed,practice:false,openingFeed:true,gardenRacks:true});
  return createPhysics({matchH,observe,polish,shifting,gardenRacks:shifting,layoutSeed,onImpact:trace?.impact});
}
let p=newPhysics();
const newGuide=()=>aim?(polish?createTutor():createGuide()):null;
const newMeter=()=>observe?createObserver(aim?'B':'A'):null;
let meter=newMeter(), guide=newGuide(), hint=null;
let run=newRun({matchH,polish,shifting,flowerRoutes}), previousPhase='ready', renderer, running=false;
let time=0, prev=0, residual=0, power=0, charge=null, chargeStart=0;
let feedbackUntil=0, feedbackPriority=0, events=[], activeTime=0, goalUntil=0;
let didUseBoard=false, hudBalls=-1, banked=0, isNew=false;
const held={left:false,right:false};
// At low frame rates a tap can begin and end between two RAF callbacks.
// Latch just the first coil impulse (4 ticks), never a full swing or a second hit.
const impulse={left:0,right:0};
let drill=null;
const phase=()=>drill?.phase??run.phase;
const gameOn=()=>phase()==='ready'||phase()==='playing';

function resize(){
  if (!renderer) return;
  const w=stage.clientWidth,h=stage.clientHeight;
  if (!w || !h) return;
  stage.style.setProperty('--w',w+'px');
  const safeTop=parseFloat(getComputedStyle(document.querySelector('header')).paddingTop)-3;
  const insets=getComputedStyle(veil);
  const safeBottom=parseFloat(insets.paddingBottom)-12;
  const topUI=Math.max(58, Math.min(83, w*.19))+safeTop;
  const bottomUI=Math.max(58,Math.min(84,w*.19))+safeBottom;
  const room=Math.max(0,h-w*4/3);
  const outside=Math.max(h-w*1.74,Math.min(room,topUI+bottomUI));
  const top=Math.round(outside*topUI/(topUI+bottomUI));
  const bottom=Math.round(outside-top);
  stage.style.setProperty('--top',top+'px');
  stage.style.setProperty('--bottom',bottom+'px');
  renderer.resize(canvas.clientWidth,canvas.clientHeight,Math.min(window.devicePixelRatio||1,3));
  if(phase()==='paused') draw(0);
}
function post(e){events.push(e);audio.play(e);}
function show(text,sec=1.25,priority=1,look=''){
  if (feedbackUntil>time && feedbackPriority>priority) return;
  feedbackUntil=time+sec;feedbackPriority=priority;
  $('goal').hidden=true;feedback.className='flash '+look; feedback.textContent=text;
}
function silence(){$('goal').hidden=false;feedback.textContent='';feedback.className='';feedbackUntil=0;feedbackPriority=0;}
function setSide(side,down){
  if (held[side]===down) return;
  held[side]=down;
  if(!down&&side==='left'){
    if(!drill&&run.phase==='playing')trace?.action('release');
    p.cancelHold();
  }
  if(down)impulse[side]=4;
  stage.classList.toggle(side+'-down',down);
  $(side).setAttribute('aria-pressed',String(down));
  audio.play({type:down?'flip':'release',i:side==='left'?0:1,x:side==='left'?212:834});
}
function syncKeys(){
  let l=false,r=false;
  for(const side of keys.values()){ if(side==='left') l=true; if(side==='right') r=true; }
  setSide('left',l||(oneHand&&r));setSide('right',r||(oneHand&&l));
}
function setCharge(on){
  stage.classList.toggle('charging',on);
  if(!on){power=0;charge=null;launch.style.removeProperty('--power');}
  put('launchText',matchH?(on?'松开发球':'发球'):(on?'松开发射':'按住蓄力'));
  put('releaseHint',matchH?'':(on?'蓄力中':'松开发射'));
}
function clearInput(){
  p.cancelHold();keys.clear();syncKeys();impulse.left=impulse.right=0;setCharge(false);
  for(const el of [$('left'),$('right'),launch]) el.blur();
}
function startCharge(id){
  if(charge!==null || run.phase!=='ready') return;
  charge=id;chargeStart=performance.now();setCharge(true);
}
function getPower(){return Math.max(0,Math.min(1,(performance.now()-chargeStart)/960));}
function launchBall(force){
  const e=fire(run); if(!e)return;
  meter?.launch(run.number);
  trace?.action('launch',force,run.number);
  p.launch(force,{feed:shifting&&run.saver});setCharge(false);activeTime=0;
  post(e);silence();hud();
}
function endControl(id,cancel=false){
  // Mobile Safari can require the ending touch to unlock an AudioContext.
  if(!cancel&&(id===charge||keys.has(id)))audio.unlock();
  if(id===charge){ if(cancel) setCharge(false); else launchBall(getPower()); }
  if(cancel && !drill && keys.has(id) && polish && guide)hint=guide.clear();
  if(keys.delete(id)){
    syncKeys();
    if(cancel){
      if(!held.left)impulse.left=0;
      if(!held.right)impulse.right=0;
    }
  }
}
function pressPad(id,side){
  if(!gameOn()||keys.has(id)||(drill&&!drill.acceptsPad))return;
  keys.set(id,side);syncKeys();
  if(run.phase==='playing')didUseBoard=true;
}
function pointerDown(e){
  if(!gameOn() || (e.pointerType==='mouse'&&e.button!==0))return;
  e.preventDefault();audio.unlock();
  const b=table.getBoundingClientRect();
  const x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;
  const shooting=run.phase==='ready'&&(e.currentTarget===launch || (x>.86&&y>.21&&y<.85) || (x>.2&&x<.8&&y>.77));
  const id='p'+e.pointerId;
  try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  if(shooting)startCharge(id);
  else pressPad(id,e.currentTarget.dataset.pad);
}
for(const el of [$('left'),$('right'),launch]){
  el.addEventListener('pointerdown',pointerDown);
  el.addEventListener('lostpointercapture',e=>endControl('p'+e.pointerId,true));
  el.addEventListener('contextmenu',e=>e.preventDefault());
}
window.addEventListener('pointerup',e=>endControl('p'+e.pointerId));
window.addEventListener('pointercancel',e=>endControl('p'+e.pointerId,true));
launch.addEventListener('click',e=>{
  // Keyboard, switch control and assistive activation don't dispatch a pointer pair.
  if(e.detail===0 && run.phase==='ready' && charge===null){audio.unlock();launchBall(.6);}
});
const mapping={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
window.addEventListener('keydown',e=>{
  if(!running||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='Escape'||e.code==='KeyP'){
    if(e.repeat)return;
    e.preventDefault();
    if(phase()==='paused')resume();else if(gameOn())pauseGame();
    return;
  }
  if(!gameOn()){
    if(e.code==='Tab'&&!veil.hidden){
      const buttons=[...content.querySelectorAll('button')];
      const i=buttons.indexOf(document.activeElement);
      if(i<0||(e.shiftKey&&i===0)||(!e.shiftKey&&i===buttons.length-1)){
        e.preventDefault();buttons[e.shiftKey?buttons.length-1:0]?.focus();
      }
    }
    return;
  }
  if(e.code==='KeyM'&&!e.repeat){toggleSound();show(audio.muted?'声音已关':'声音已开');return;}
  let side=mapping[e.code];
  if((e.code==='Enter'||e.code==='Space')&&document.activeElement?.dataset.pad)side=document.activeElement.dataset.pad;
  if(side) {
    e.preventDefault();
    if(!e.repeat){audio.unlock();pressPad(e.code,side);}
  } else if(e.code==='Space'&&run.phase==='ready'&&document.activeElement!==pause){
    e.preventDefault();
    if(!e.repeat){audio.unlock();startCharge(e.code);}
  }
});
window.addEventListener('keyup',e=>{
  if(charge===e.code||keys.has(e.code)){e.preventDefault();endControl(e.code);}
});
function toggleSound(){audio.setMuted(!audio.muted);write('muted',audio.muted?1:0);}
function updateModes(){
  if(!$('sound')) return;
  $('sound').textContent='声音 · '+(audio.muted?'关':'开');
  $('sound').setAttribute('aria-pressed',String(!audio.muted));
  $('hand').textContent='单手 · '+(oneHand?'开':'关');
  $('hand').setAttribute('aria-pressed',String(oneHand));
  put('handTip',oneHand?'点任意一侧，两块挡板一起弹起。':'点左、右半屏，分别控制两块挡板。');
}
function openSheet(title,body,seal=venue){
  clearInput();silence();table.inert=true;
  put('heading',title);put('seal',seal);content.innerHTML=body;
  veil.hidden=false;sheet.scrollTop=0;sheet.focus({preventScroll:true});hud();
}
function closeSheet(){
  veil.hidden=true;table.inert=false;content.replaceChildren();
  presentation?.reset();
  clearInput();prev=0;residual=0;hud();
}
function addExport(){
  if(!meter)return;
  const button=document.createElement('button');
  button.className='dim';button.id='exportStats';button.textContent='导出本局命中 · JSON';
  button.onclick=()=>{
    const data={...meter.snapshot(),rules:polish?'heart':'classic',score:run.score,phase:run.phase,modules:run.modules};
    const file=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);link.download='greenhouse-'+data.variant+'.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  content.append(button);
}
function pauseGame(){
  if(!running || !gameOn()) return;
  if(!drill&&guide){
    hint=guide.clear();
    // Pause normally freezes the last canvas; erase any residual engravings.
    draw(0);
  }
  const current=drill??run;
  trace?.action('pause');journal?.save(trace,'paused');
  previousPhase=current.phase; current.phase='paused'; audio.pause(true);
  const lesson=matchH?'同一来球，靠板根早拍打左花，靠板尖晚拍打右花。左花本阵首次送回左板；右花开浅溪不托球。再挥一杆打中白荷，三阵盛放即通关。':flowerRoutes?'先用挡板击花。左花改道稳回左板，集齐花苞开荷；右花让白荷先开，也打开右下近道。':shifting?'击破花苞，等白荷盛开，再挥拍打中白荷。':polish?'点亮三灯，再用挡板把球打进金色机心。':'打亮三盏花灯，让温室盛放。';
  openSheet(drill?'练习暂停':'已暂停',
    '<button id="continue" class="metal">继续'+(drill?'练习':'游戏')+'</button>'+
    '<div class="toggleLine"><button id="sound" class="dim"></button><button id="hand" class="dim"></button></div>'+
    '<p id="handTip" class="tip"></p>'+
    (drill?'<button id="retryShot" class="dim">再试这球</button><button id="backToResult" class="dim">返回结算</button>':
    '<p class="tip">'+lesson+'<br>'+(flowerRoutes?'白荷命中后，下一阵可以重新选路。':shifting?'左坡沾满花粉，下次可多破一朵。':'左坡充电，下一次撞灯可多亮一盏。')+'</p>'+
    '<button id="restart" class="dim">重新开始</button>'+
    '<small class="settingsSummary">'+buildMode.title+'</small>'),drill?'最后一拍 · 不计分':venue);
  if(!drill)addExport();
  if(journal)addLogExport(content,journal);
  updateModes();
  $('continue').onclick=resume;
  $('hand').onclick=()=>{oneHand=!oneHand;trace?.action('hand',oneHand);journal?.save(trace,'paused');write('oneHand',oneHand?1:0);updateModes();};
  $('sound').onclick=()=>{toggleSound();updateModes();};
  if(drill){bindPracticeButtons();return;}
  $('restart').onclick=()=>{
    if(!run.score&&run.phase==='paused'&&previousPhase==='ready'&&run.number===1){reset();return;}
    put('heading','重新开始？');
    content.innerHTML='<p class="tip">这一局的进度会清空。</p><button class="metal" id="restartYes">确认重开</button><button class="dim" id="back">继续本局</button>';
    $('restartYes').onclick=reset;$('back').onclick=resume;
    $('back').focus({preventScroll:true});
  };
}
function resume(){
  if(phase()!=='paused')return;
  trace?.action('resume');
  (drill??run).phase=previousPhase; closeSheet();audio.pause(false);
  if(run.phase==='playing')show('继续',.58);
}
pause.onclick=pauseGame;
let twoLeaf=leafPreview?createTwoLeaf():null;
function reset(){
  if(twoLeaf)twoLeaf=createTwoLeaf();
  if(phase()==='paused')journal?.save(trace,'restarted');
  drill=null;
  meter=newMeter();guide=newGuide();hint=null;
  run=newRun({matchH,polish,shifting,flowerRoutes});p=newPhysics();activeTime=0;time=0;banked=0;
  didUseBoard=false;isNew=false;goalUntil=0;hudBalls=-1;
  events=[];closeSheet();audio.pause(false);post({type:'reset',x:543,y:724});
}
const botanicalCards={
  coil:new URL('../assets/pollen-pod.webp',import.meta.url).href,
  magnet:new URL('../assets/borrow-mushroom.webp',import.meta.url).href,
};
function partCopy(id){
  if(shifting&&id==='coil')return {...parts.coil,name:'花粉荚',effect:'挥拍撞荚，下次多破一朵；满粉撞荚全破',hint:'先走左坡，再撞右上花粉荚'};
  if(shifting&&id==='magnet')return {...parts.magnet,name:'借力菇',
    effect:oneHand?'松手高弹，提前按住任一侧送回左挡板':'松手高弹，提前按住左侧送回左挡板',
    hint:oneHand?'碰菇前按住任一侧，左挡板接球':'碰菇前按住左侧，左挡板接球'};
  if(shifting&&id==='vine')return {...parts.vine,effect:'救回反击，多击破一朵'};
  if(polish&&oneHand&&id==='magnet'){
    return {...parts.magnet,effect:'提前按住，入花送左板',hint:'入花前按住任一侧，左板托球'};
  }
  return parts[id];
}
function offer(){
  const ids=options(run);
  const cards=ids.map(id=>{
    const o=partCopy(id);
    const image=(shifting&&botanicalCards[id])||'./assets/'+id+'.webp';
    return '<button class="choice" data-part="'+id+'"><img alt="" src="'+image+'">'+
      '<span><strong>'+o.name+'<small>'+o.place+'</small></strong>'+o.effect+'</span></button>';
  }).join('');
  openSheet(shifting?'选个帮手':'种下一件机关', cards+
    '<p class="tip">'+(shifting?'已击破的花苞保留，选中的帮手留到本局结束。':'已亮的花灯保留，机关持续到本局结束。')+'</p>',
    '第 '+run.number+' 球结束 · 还剩 '+(3-run.number)+' 球');
  let selection=0;
  for(const button of content.querySelectorAll('.choice')){
    // A drain may reveal a card directly under a finger still on a pad.
    // Never spend that release on an upgrade. Keyboard/AT clicks have detail 0.
    let pressedHere=false;
    button.onpointerdown=()=>{pressedHere=true;};
    button.onpointercancel=()=>{pressedHere=false;};
    button.onclick=async event=>{
      if(event.detail&&!pressedHere)return;
      pressedHere=false;
      const ticket=++selection;
      audio.unlock();
      const pending=renderer.prepare?.(button.dataset.part);
      if(pending){
        const tip=content.querySelector('.tip');
        tip.textContent='正在载入'+partCopy(button.dataset.part).name+'…';
        try{await pending;}
        catch{
          if(ticket===selection)tip.textContent=shifting?'未能载入，点选卡片重试':'未能载入，点选机关重试';
          return;
        }
      }
      // A slow selection must never replace a later card or affect a new run.
      if(ticket!==selection||!button.isConnected)return;
      const e=choose(run,button.dataset.part); if(!e)return;
      trace?.action('choose',e.module);
      p.park();closeSheet();post(e);
      show(partCopy(e.module).name+'已生长',1.16);goalUntil=time+4;
    };
  }
}
function finish(){
  isNew=run.score>record;
  if(isNew){record=run.score;write(bestKey,record);}
  audio.play({type:'over'});
  summary();
}
function summary(){
  if(matchH){
    const won=run.blooms===3;const best=Number(stored('fewest',0));
    if(won&&(!best||run.number<best))write('fewest',run.number);
    const few=Number(stored('fewest',0));
    openSheet(won?'三阵盛放':'雨歇了','<div class="result"><b>'+run.blooms+' / 3 阵</b><p>用球 '+run.number+' · '+(['两路未成','左路打成','右路打成','两路打成'][run.routesWon])+'</p><p>浅溪精准 '+run.precise+' 次 · 最少用球 '+(few||'暂无')+'</p></div><button class="metal" id="again">再来一局</button>', '花路三球正局');addLogExport(content,journal);$('again').onclick=reset;return;
  }
  const available=!flowerRoutes&&canPractice(run);
  const stats=shifting?(run.blooms?'命中白荷 '+run.blooms+' 次':lotusFed(run)?'白荷已开':'击破 '+run.bestLit+' / 3 朵')
    :run.blooms?'盛放 '+run.blooms+' 次':polish&&lotusFed(run)?'已打开机心':'最多点亮 '+run.bestLit+' / 3 盏';
  const tip=available?'差最后一拍。练习用固定来球，不计分。':run.blooms
   ?(flowerRoutes?'下一局，试试先打另一侧的花。':shifting?'换个帮手，试试不同的球路。':'再种一种机关，试试不同的球路。')
   :polish&&lotusFed(run)?(shifting?'白荷已开。下一次，用挡板把球打中白荷。':'三灯已齐。下一次，用挡板把球打进金色花心。')
   :run.rampCount===0?(shifting?'试着用右挡板打进左侧的树根坡道。':'试着用右挡板打进左侧的琥珀坡道。')
   :run.modules.includes('coil')?shifting?'先走左坡沾满花粉，再撞花粉荚，击破剩下的花苞。':'让蓄电的球撞到引雷柱，一次点亮三灯。':shifting?'从左坡沾满花粉，再撞花苞可多击破一朵。':'从左坡充电，再撞一盏花灯，可多亮一盏。';
  openSheet(run.blooms?victory:'雨歇了',
    '<div class="result"><b>'+digits(run.score)+'</b><p>'+stats+' · 最高连击 ×'+run.bestStreak+
    '</p><p>'+(isNew?'新纪录':'最佳')+' · '+digits(record)+'</p></div><p class="tip">'+tip+'</p>'+
    (available?'<button class="metal" id="lastShot">再试这球</button>':'')+
    '<button class="'+(available?'dim':'metal')+'" id="again">再来一局</button>',venue+(run.blooms?' · 通关':' · 本局结束'));
  addExport();
  if(journal)addLogExport(content,journal);
  $('again').onclick=reset;
  if(available)$('lastShot').onclick=()=>startPractice(false);
}
function startPractice(retry){
  if(!canPractice(run))return;
  if(drill?.phase==='paused')journal?.save(trace,'restarted');
  trace=newTrace({practice:true,retry,reduced:lowMotion.matches});
  drill=createLastShot({retry,reduced:lowMotion.matches,onImpact:trace?.impact});
  events=[{type:'reset'}];
  closeSheet();audio.pause(false);draw(0);
}
function bindPracticeButtons(){
  $('retryShot').onclick=()=>startPractice(true);
  $('backToResult').onclick=()=>{
    trace=regularTrace;drill=null;events=[{type:'reset'}];
    audio.pause(false);summary();draw(0);
  };
}
function practiceResult(){
  const {success,message}=drill.result;
  openSheet(success?victory:'这一拍未中',
    '<p class="tip">'+(shifting?message.replaceAll('金心','白荷'):message)+'</p>'+
    '<button class="metal" id="retryShot">'+(success?'再练一球':'再试这球')+'</button>'+
    '<div class="toggleLine"><button class="dim" id="backToResult">返回结算</button>'+
    '<button class="dim" id="again">再来一局</button></div>',
    '最后一拍 · 练习不计分');
  if(journal)addLogExport(content,journal);
  bindPracticeButtons();
  $('again').onclick=reset;
}
function onBlur(){
  if(!running)return;
  if(gameOn())pauseGame();else clearInput();
  audio.pause(true);prev=residual=0;
}
window.addEventListener('blur',onBlur);
window.addEventListener('pagehide',onBlur);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)onBlur();
  else if(phase()!=='paused')audio.pause(false);
});
window.addEventListener('focus',()=>{if(running&&phase()!=='paused')audio.pause(false);});
function hud(){
  const phase=(drill??run).phase;
  if(stage.dataset.phase!==phase)stage.dataset.phase=phase;
  stage.toggleAttribute('data-drill',!!drill);
  if(drill){
    const won=drill.result?.success;
    put('goal',won?victory:'');
    put('chain',won?'一拍命中':drill.result?'这一拍未中':drill.preview?'准备接球':'');
    put('coach',drill.result?'练习不计分':'');
    if(feedbackUntil&&time>feedbackUntil)silence();
    return;
  }
  const {lit,streak,charged,blooms,number}=run;
  const remaining=3-number+(phase==='over'||phase==='choice'?0:1);
  if(hudBalls!==remaining){
    [...$('balls').children].forEach((el,i)=>el.classList.toggle('spent',i>=remaining));
    $('balls').setAttribute('aria-label','剩余 '+remaining+' 球');hudBalls=remaining;
  }
  stage.classList.toggle('charged',charged);
  if(banked!==run.score||!run.score){banked=run.score;put('score',digits(banked));}
  const count=leafCount(lit), total=lampCount(run);
  const heart=polish&&lotusFed(run);
  const goal=matchH?('阵 '+(Math.min(3,blooms+1))+' / 3 · '+(!run.route?'左花 / 右花':run.route==='right'?'浅溪已开':'白荷已开')):flowerRoutes?(!run.route?'先击左花或右花':run.route==='right'?(run.opening?'白荷初绽':'近道已开'):'树洞回球 · 花苞 '+count+' / '+total)
         :heart?(run.opening?(shifting?'白荷初绽':'机心开启中'):'')
         :charged?(shifting?'花粉已满':run.modules.includes('coil')?'已充电 · 撞右上引雷柱':'已充电 · 撞灯多亮一盏')
         :shifting&&p.state.pillars.motion?'命中白荷'
         :run.bloomTime>0?(shifting?'命中白荷 · 花苞 '+count+' / '+total:'三灯齐亮 · 温室盛放')
         :run.saved?'开球保护 · 原球重发'
         :phase==='ready'&&number>1&&time<goalUntil?partCopy(run.modules.at(-1)).hint
         :shifting?'击破花苞 '+count+' / '+total
         :count?'花灯 '+count+' / '+total+' · 还差'+['','一','两','三','四'][total-count]+'盏'
         :blooms?'盛放 '+blooms+' 次 · 再点亮三灯':polish?'点亮三灯 · 打开机心':'点亮三盏花灯';
  put('goal',goal);
  if(phase==='playing'){
    const protect=run.protection>0||run.exitingLauncher&&run.saver;
    put('chain',streak>1?'连击 ×'+streak:protect?(run.shield?'开球保护 · 藤待命':'开球保护'):run.shield?'救球藤就绪':blooms?'盛放 ×'+blooms:venue);
    const next=oneHand?'点任意一侧，双板齐弹':'轻点左右半屏弹起挡板';
    const learn=polish&&guide&&!guide.learned&&!run.modules.includes('magnet');
    put('coach',flowerRoutes?'':heart||run.receiving||run.seed||p.state.magnetReady||p.state.ball.mode==='return'?''
      :polish&&run.bloomTime?(shifting?'命中白荷':'金心命中 · 温室盛放')
      :learn&&!hint&&!charged?(oneHand?'按住屏幕，试着托稳右板':'按住右半屏，让右板接住球')
      :hint?.copy&&!protect&&!charged&&!run.bloomTime?(shifting?'松板，早拍打花，晚拍上坡':'松板，早拍打灯，晚拍上坡')
      :polish&&charged?'瞄准发光目标'
      :!didUseBoard||activeTime<4.5?next:charged?'瞄准发光目标'
      :shifting?(run.modules.includes('magnet')?'':'右板可以打进左坡')
      :run.modules.includes('magnet')?'右下磁花可把球送上坡':'右板瞄准左坡，可充电');
  }
  if(feedbackUntil&&time>feedbackUntil)silence();
}
function step(){
  const input={left:held.left||impulse.left>0,right:held.right||impulse.right>0,
    power,lit:run.lit,modules:run.modules,shield:run.shield&&!run.saver,heart:matchH?!!run.route&&run.arrived:canHitHeart(run),
    ...(flowerRoutes?{route:run.route}:{}),returnRail:!flowerRoutes&&polish&&run.blooms===0};
  if(impulse.left)impulse.left--;
  if(impulse.right)impulse.right--;
  trace?.begin(input,drill?.state??p.state);
  if(drill){
    for(const e of drill.step(input)){trace?.event(e);post(e);}
    if(drill.phase==='over'){
      journal?.save(trace,drill.result.reason);
      practiceResult();
    }
    return;
  }
  const contacts=p.step(STEP,input);
  trace?.rack(p.state.pillars);
  if(trace&&run.phase==='playing'&&trace.ticks%1200===0)checkpoint();
  tick(run,STEP,p.state.ball.mode);
  if(run.phase==='playing'){
    activeTime+=STEP;
    meter?.step(contacts,p.flips);
    if(guide){
      input.blockTutor=run.lit===lampMask(run)||run.bloomTime>0||run.charged||!!run.seed||!!run.receiving;
      hint=guide.step(p.state,input,contacts,p.flips);
    }
  }
  for(const e of scoringOrder(run,contacts,p.flips)){
    const gain=run.score;
    const litBefore=run.lit;
    const extras=applyHit(run,e,p.state.pillars?.posts);
    twoLeaf?.observe(e,litBefore,extras,time);
    trace?.event(e,run,extras);
    // Undecided launch bounces are still audible, but shouldn't look like
    // broken buds, and gate contacts reuse the existing ramp sound.
    if(!['arrival','first_contact','active_flip'].includes(e.type)){
      const type=flowerRoutes&&e.type==='bumper'&&run.lit===litBefore&&!(litBefore&(1<<e.i))
        ?'wall':e.type==='root_return'||e.type==='creek_enter'?'ramp':e.type;
      post({...e,type,points:run.score-gain});
    }
    for(const additional of extras){
      if(matchH&&additional.type==='root_return')p.rootFromHit();
      p.pillars?.onEvent(additional);
      meter?.bonus(additional);post(additional);
    }
    if(extras.some(ev=>ev.type==='open')){
      hint=guide?.clear();
      // The old calibrated right-bat lamp band applies to the fixed rack only.
      if(shifting)guide=null;
      silence();
    }
    else if(extras.some(ev=>ev.type==='bloom')) show(shifting?'白荷  +3 000':'盛放  +3 000',polish ? .92 : 1.35,4,'bright');
    else if(extras.some(ev=>ev.type==='discharge'))show(shifting?'连锁击破':'连锁点灯',.92,3,'spark');
    else if(e.type==='pull'&&!shifting)show('磁花牵引 · 踏上左坡',1.1,3);
    else if(!flowerRoutes&&e.type==='ramp'&&(!polish||run.lit!==lampMask(run)))show(shifting?'树根坡道 · 花粉已满':'琥珀坡道 · 充电',1.08,2,'spark');
    else if(e.type==='vine')show(polish?'藤蔓救球 · 右板接住':'藤蔓救球',1.32,2);
    else if(e.type==='magnet'&&!e.cradle&&!shifting)show('磁花回弹',.72,1);
    if(matchH&&run.phase==='over'&&e.type==='heart'){journal?.save(trace,'won');finish();return;}
    if(e.type==='drain'){
      if(guide)hint=guide.clear();
      if(run.phase==='ready'){
        clearInput();p.park();show(run.saved?'开球保护 · 原球重发':'准备下一球',1.4,4);
      } else if(run.phase==='choice') offer();
      else if(run.phase==='over')finish();
      journal?.save(trace,run.phase);
      return;
    }
  }
}
function draw(dt){
  const {ball,angles}=drill?.state??p.state;
  const shown=dt>0?presentation?.sample(ball,residual)??ball:ball;
  const lit=drill?(drill.result?.success?0:7):run.lit;
  renderer.render({
    time,dt,hint:drill?null:hint,phase:phase(),ball:shown,angles,pillars:drill?null:p.state.pillars,...held,power,drill,
    // The physical vine stays visible while launch protection takes precedence.
    modules:drill?[]:run.modules,shield:!drill&&run.shield,charged:!drill&&run.charged,
    seed:drill?null:run.seed,receiving:drill?null:run.receiving,
    flowerRest:shifting&&!drill?p.flowerRest():0,
    twoLeaf:drill?null:twoLeaf?.view(time,lit===lampMask(run)),
    openingLeaf:shifting&&!drill&&p.openingLeaf(),
    magnetReady:!drill&&p.state.magnetReady&&ball.mode==='free',
    ...(flowerRoutes?{flowerRoutes:true,route:run.route,...(matchH?{matchH:true,rootUsed:run.rootUsed,rootTrack:p.state.hRoot}: {})}:{}),
    polish,lampCount:drill?3:lampCount(run),heartOpen:polish&&(drill?lit===lampMask(run):lotusFed(run))?1-run.opening/HEART.opening:0,
    lit:!polish&&run.bloomTime>0?7:lit,blooms:run.blooms,reducedMotion:lowMotion.matches,
    ...(shifting&&drill?practiceGardenFrame(drill):{}),
  },events);
  events=[];
}
function loop(stamp){
  try {
    const gap=prev?Math.max(0,stamp-prev):0;
    const dt=Math.min(.065,gap/1000);
    prev=stamp;
    if(phase()!=='paused' && !document.hidden){
      const measure=!!trace&&(phase()==='playing'||charge!==null);
      const start=measure?performance.now():0;
      let steps=0;
      time+=dt;
      if(charge!==null&&!matchH){
        power=getPower();
        launch.style.setProperty('--power',power.toFixed(3));
        put('releaseHint',power>=1?'蓄力已满':'蓄力中');
      }
      if(gameOn()){
        residual+=dt;
        for(let i=0;i<8&&residual>=STEP&&gameOn();i++){
          presentation?.capture(drill?.state.ball??p.state.ball);
          residual-=STEP;steps++;step();
        }
      }else residual=0;
      const afterStep=measure?performance.now():0;
      hud();audio.update(drill?.state.ball??p.state.ball,power,drill?.preview||drill?.result?'over':phase());draw(dt);
      if(measure)trace?.frame(gap,afterStep-start,performance.now()-afterStep,steps,phase());
    }
    requestAnimationFrame(loop);
  } catch(error) { fail(error); }
}
function fail(error){
  running=false;audio.pause(true);
  console.error(venue+'无法运行',error);
  $('boot').hidden=false;
  $('boot').innerHTML='<div class="intro"><h1>球台未能就绪</h1><button class="metal" id="retry">重新载入</button></div>';
  $('retry').onclick=()=>location.reload();
}
async function boot(){
  const {createRenderer}=await import('./render.js');
  renderer=await createRenderer(canvas,{polish,shifting,leafPreview,flowerRoutes});
  resize();hud();draw(0);
  $('boot').hidden=true;running=true;
  new ResizeObserver(resize).observe(stage);
  window.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);
  requestAnimationFrame(loop);
}
boot().catch(fail);
