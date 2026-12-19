// 雨后温室 · deterministic, single-ball dynamics (logical px, seconds).
// Coordinates are measured on the PLAYING surface, not the tops of the rails.
// This module deliberately owns neither score, inventory nor wall-clock time.
import { STEP, R, BUMPERS, FLIPPERS, SOCKETS, LAUNCH, DRAIN, RAMP, HEART } from './contract.js';
import { track, returnPath, gatherTime, returnTime } from './tracks.js';
import {matchPillars,feedTrack} from './match-h.js';
import { createPillars } from './pillars.js';

import { CREEK_TO_LOTUS, ROOT_RETURN, entersCreek } from './flower-route.js';

const GRAVITY = 1380;
const MAX_SPEED = 2280;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const unit = n => Number.isFinite(n) ? clamp(n, 0, 1) : 0;
const idleInput = {};

// Clockwise inner faces. The open end between the two lower guides is the
// drain, not a sensor in the middle of a solid floor. The raised glass ramp
// physically covers the region to the left of its inner steel lip.
const rim = [
  [475,1340],[465,1228],[454,1200],[425,1181],[211,1100],
  [185,1084],[193,1041],[207,1010],[175,981],[117,934],[95,899],
  [92,854],[103,730],[181,754],[224,747],[281,677],
  [251,642],[211,614],[174,573],[161,531],[164,490],[183,448],
  [212,425],[263,401],[307,371],[340,330],[355,272],[374,247],
  [404,225],[462,206],[521,194],[582,190],[637,199],
  [691,223],[719,221],[759,205],[802,212],[851,232],[884,258],
  [898,289],[899,323],[888,363],[873,410],[917,435],[939,480],
  [962,589],[959,630],[932,689],[928,737],[943,830],[940,875],
  [926,906],[891,941],[849,971],[808,1006],[824,1040],[856,1081],
  [833,1101],[622,1180],[590,1200],[580,1228],[570,1340],
];
const rails = rim.slice(1).map(([ex,ey],i) => {
  const [x,y] = rim[i], dx=ex-x, dy=ey-y;
  return {x,y,dx,dy, inv:1/(dx*dx+dy*dy),
    l:Math.min(x,ex)-R, r:Math.max(x,ex)+R,
    t:Math.min(y,ey)-R, b:Math.max(y,ey)+R};
});

const launchPath = track([
  [LAUNCH.x,LAUNCH.y],[1027,753],[1007,600],[973,454],[949,354],
  [916,285],[884,253],[851,239],[813,239],
]);
const rampPath = track([
  [RAMP.x,RAMP.y],[166,651],[116,598],[96,525],[109,459],
  [152,401],[236,356],[285,314],[298,273],[295,224],
  [326,194],[415,164],[540,151],[632,153],[687,170],
  [712,193],[733,250],
]);

// The field may only save a near miss at the *last* substep before
// leaving the glass mouth. It never replaces or accelerates a normal entry.
export function magneticLip(rx,ry,vx,vy,dt) {
  const distance=rx*rx+ry*ry;
  return distance>=(RAMP.r+R)**2 && distance<(RAMP.r+2*R)**2 &&
    rx>-28 && ry>-24 && (rx+vx*dt<=-28 || ry+vy*dt<=-24) &&
    vx<-80 && vy<-30 && rx*vx+ry*vy<0 && -(vx*.73+vy*.68)>300;
}

export function createPhysics({observe=false,polish=false,paired=false,shifting=false,gardenRacks=false,layoutSeed,matchH=false,onImpact}={}) {
  const tracking=observe||polish;
  // Optional diagnostics tap, below sound cooldowns. A single 120 Hz tick
  // can contain several different contacts; the frame-end velocity is not
  // the outgoing direction of an individual strike.
  let first=false,arrival=false,origin=-1;
  let substep=0;
  function impact(type,i,vx,vy,normalSpeed){
    if(matchH && first && !['flipper','rail_exit','creek_exit'].includes(type)){
      first=false;events.push({type:'first_contact',kind:type,i,x:ball.x,y:ball.y});
    }
    onImpact?.(substep,type,i,ball,vx,vy,normalSpeed);
  }
  let direct,aperture,lipReady,heartArmed,feedArmed;
  const ball = {};
  const angles = [0,0], omega = [0,0];
  const state = {ball,angles};
  const pillars=matchH?matchPillars():shifting&&polish&&!paired?createPillars(layoutSeed,gardenRacks):null;
  if(pillars)state.pillars=pillars.state;
  let heldTime;
  function cancelHold(){heldTime=0;state.magnetReady=false;}
  const flips=[],struck=[false,false],armed=[false,false],down=[false,false];
  const quietUntil = Object.create(null);
  let path, travel, speed, release, branch, nextNode, entryX, entryY, returnAge;
  let time, slowX, slowY, slowAt, vineUsed, magnetUntil, assistedAt;
  let events, hasCoil, hasMagnet, hasVine, openBuds=0;

  function resetDwell() { slowX=ball.x; slowY=ball.y; slowAt=time; }
  function park() {
    Object.assign(ball,{x:LAUNCH.x,y:LAUNCH.y,vx:0,vy:0,mode:'ready',progress:0});
    for (let i=0; i<2; i++) { angles[i]=FLIPPERS[i].rest; omega[i]=0; }
    first=arrival=false;flips.length=0;struck.fill(false);armed.fill(false);down.fill(false);
    direct=-1;aperture=lipReady=heartArmed=feedArmed=false;
    cancelHold();
    time=magnetUntil=0; vineUsed=false; assistedAt=-10;
    for (const key in quietUntil) delete quietUntil[key];
    resetDwell();
  }

  function emit(type, strength=1, i, cooldown=0) {
    const key = i===undefined ? type : type+i;
    if (quietUntil[key] > time) return;
    quietUntil[key]=time+cooldown;
    const evt = {type,x:ball.x,y:ball.y,strength:unit(strength)};
    if (i!==undefined) evt.i=i;
    events.push(evt);
    return evt;
  }

  function startPath(mode, curve, velocity=0, power=0) {
    path=curve; nextNode=1; speed=velocity; travel=0; release=power;
    entryX=ball.x-curve.nodes[0].x; entryY=ball.y-curve.nodes[0].y;
    ball.mode=mode; ball.progress=0;
  }
  function launch(power,{feed=false}={}) {
    if (ball.mode!=='ready') return;
    feedArmed=feed&&!!pillars;
    const pull=0.02 + 0.98*unit(power);
    startPath('launch',matchH?feedTrack:launchPath,matchH?1500:1390+780*pull,pull);
    ball.vy=-speed;
  }

  function rideReturn(dt) {
    // Gather from the actual swept contact, never teleport from the rim.
    // Ease to rest at the centre, then accelerate into the covered track.
    returnAge=Math.min(returnTime,returnAge+dt);
    const u=unit((returnAge-gatherTime)/(returnTime-gatherTime));
    const blend=Math.max(0,1-returnAge/gatherTime)**2;
    const exitSpeed=Math.hypot(80,480);
    const slope=exitSpeed*(returnTime-gatherTime)/path.length;
    const distance=u*u*((3-slope)+(slope-2)*u)*path.length;
    moveOnPath(dt,distance,blend);
    ball.progress=returnAge/returnTime;
    if(returnAge>=returnTime){
      ball.mode='free';ball.progress=0;
      const {vx,vy}=ball;
      ball.vx=80;ball.vy=480;
      if(matchH||onImpact)impact('rail_exit',null,vx,vy);
      emit('rail_exit');resetDwell();
    }
  }
  function moveOnPath(dt,distance,blend) {
    const {nodes}=path;
    while (nextNode<nodes.length-1 && nodes[nextNode].s<distance) ++nextNode;
    const a=nodes[nextNode-1], b=nodes[nextNode];
    const f=(distance-a.s)/(b.s-a.s);
    const x=a.x+f*(b.x-a.x)+blend*entryX, y=a.y+f*(b.y-a.y)+blend*entryY;
    ball.vx=(x-ball.x)/dt; ball.vy=(y-ball.y)/dt;
    ball.x=x; ball.y=y;
  }
  function rideBranch(dt){
    travel=Math.min(path.length,travel+speed*dt);
    moveOnPath(dt,travel,Math.max(0,1-travel/100));
    ball.progress=travel/path.length;
    if(travel<path.length)return;
    const {vx,vy}=ball;
    ball.mode='free';ball.progress=0;
    // The last part to the white lotus is real free flight, not a score cue.
    if(branch==='right'){ball.vx=-1090;ball.vy=-615;}
    else {ball.vx=80;ball.vy=480;heartArmed=false;}
    const exit=branch==='left'?'rail_exit':'creek_exit';
    if(matchH||onImpact)impact(exit,null,vx,vy);
    emit(exit);resetDwell();
  }

  function ride(dt) {
    const launching=ball.mode==='launch';
    travel=Math.min(path.length,travel+speed*dt);
    moveOnPath(dt,travel,Math.max(0,1-travel/148));
    ball.progress=travel/path.length;
    if (travel>=path.length) {
      ball.mode='free'; ball.progress=0;
      // A weak shot falls onto the right bumper. A firmer pull can thread
      // the upper orbit and strike the upper leaf; no forced score events.
      if (launching) {
        ball.vx=matchH?90:-540-985*release; ball.vy=matchH?80:352-540*release;
      } else {
        ball.vx=125+110*release; ball.vy=640+205*release;
      }
      resetDwell();
    }
  }

  function moveFlippers(dt,input) {
    for (let i=0; i<2; i++) {
      const {up,rest}=FLIPPERS[i];
      const pressed = i===0 ? input.left : input.right;
      if(tracking&&!pressed)struck[i]=false;
      if(polish){
        if(!down[i]&&pressed)armed[i]=aperture;
        down[i]=!!pressed;
      }
      const target=pressed?up:rest, prev=angles[i];
      // 94 ms solenoid rise, 107 ms spring return. A short tap can reverse
      // mid-swing; no cooldown or repeat impulse while the button stays down.
      const delta=(pressed?9.45:8.25)*dt;
      angles[i]=prev+clamp(target-prev,-delta,delta);
      // The return spring yields when a draining ball lies between the
      // underside and the guide. Never squeeze the ball through a solid wall.
      if (paired && input.follow) angles[i]=input.follow[i];
      else if (!pressed && prev!==rest) {
        const turn=angles[i]-prev;
        // Paired, synchronous microsteps only: either ball can obstruct
        // the same returning blade. Its sibling consumes this exact angle.
        if (returnBlocked(i,turn,ball) || (paired&&input.other&&returnBlocked(i,turn,input.other)))
          angles[i]=prev;
      }
      omega[i]=(angles[i]-prev)/dt;
    }
  }

  function returnBlocked(i,turn,b) {
    if(b.mode!=='free'||b.y<=880)return false;
    const f=FLIPPERS[i], dx=b.x-f.x, dy=b.y-f.y;
    const ax=Math.cos(angles[i]), ay=Math.sin(angles[i]);
    const across=ax*dy-ay*dx, along=ax*dx+ay*dy;
    if (turn*across<=0 || along<0 || along>f.len+f.tip+R) return false;
    const k=(f.tip-f.base)/f.len;
    const s=clamp(along+k*Math.abs(across)/Math.sqrt(1-k*k),0,f.len);
    return (dx-ax*s)**2+(dy-ay*s)**2 < (R+f.base+k*s)**2;
  }

  function collideFlipper(i) {
    const f=FLIPPERS[i], dx=ball.x-f.x, dy=ball.y-f.y;
    if (Math.abs(dx)>f.len+f.base+R || Math.abs(dy)>f.len+f.base+R) return;
    const ax=Math.cos(angles[i]), ay=Math.sin(angles[i]);
    const k=(f.tip-f.base)/f.len;
    // Envelope of a continuum of disks from hinge to tip (tapered capsule).
    // Include the taper term when projecting; otherwise resting balls stick.
    const s=clamp(dx*ax+dy*ay+k*Math.abs(dy*ax-dx*ay)/Math.sqrt(1-k*k),0,f.len);
    const hx=dx-s*ax, hy=dy-s*ay, d2=hx*hx+hy*hy;
    const rad=f.base+s*k, gap=R+rad;
    if (d2>=gap*gap) return;
    const d=Math.sqrt(d2), nx=d?hx/d:0, ny=d?hy/d:-1;
    ball.x+=nx*(gap-d); ball.y+=ny*(gap-d);
    // Contact normal speed is measured against the *moving* rubber face,
    // not a fixed launch vector. Contact point and press timing determine aim.
    const arm=omega[i]*s*(ax*ny-ay*nx);
    const close=arm-(ball.vx*nx+ball.vy*ny);
    if (close<=0) return;
    // A catch on the paddle face counts; grazing the extreme tip into the
    // drain is not a playable arrival.
    if(close>=120||(ny<-.35&&s<f.len-5))feedArmed=false;
    const live=arm>100;
    const e=live?0.56:close<100?0:0.37;
    const impulse=close*(1+e);
    const slip=ball.vy*nx-ball.vx*ny-omega[i]*(s*(ax*nx+ay*ny)+rad);
    // Arcade rubber transfers some outgoing shear along the blade as it
    // flexes. This bounded outward bias grows towards the tip: an early
    // press drives up-table, a later shot crosses the table. No target lock.
    const friction=live ? Math.sign(omega[i])*0.23*impulse*(s/f.len)
      : clamp(slip*0.055,-0.22*close,0.22*close);
    const {vx,vy}=ball;
    ball.vx+=nx*impulse+ny*friction; ball.vy+=ny*impulse-nx*friction;
    if(!matchH&&onImpact)impact('flipper',i,vx,vy,close);
    // The independent strike channel never changes the original sound event.
    const upward=live && omega[i]*(f.up-f.rest)>0 && ny<0;
    if(!upward||direct!==i)direct=-1;
    if(tracking&&!struck[i]&&upward&&close>160){
      if(matchH){
        first=true;origin=i;arrival=false;
        // A shaped rubber surface: a heel strike travels up the near lane,
        // a tip strike crosses the deck. Same map regardless of locked route.
        const u=s/f.len;const angle=i===0?(-83+31*unit((u-.33)/.28)):(-97-31*unit((u-.33)/.28));
        const a=angle*Math.PI/180;ball.vx=1850*Math.cos(a);ball.vy=1850*Math.sin(a);
      }
      if(polish){
        // A single upswing can push the ball repeatedly. Only its first
        // genuine hit may arm this shot; later impulses cannot renew it.
        lipReady=hasMagnet;
        direct=aperture && armed[i] && ball.vy<0 ? i : -1;
        // Score eligibility follows actual contact, not the earlier button edge.
        if(aperture)heartArmed=true;
      }
      struck[i]=true;
      flips.push({type:'active_flip',slot:events.length,i,position:s/f.len,x:ball.x,y:ball.y});
    }
    if(matchH&&first&&(!upward||origin!==i)){first=false;events.push({type:'first_contact',kind:'flipper',i,x:ball.x,y:ball.y});}
    if(matchH&&onImpact)impact('flipper',i,vx,vy,close);
    if (close>160) emit('flipper',close/2200,i,0.085);
  }

  function collideRails() {
    for (const segment of rails) {
      if (ball.x<segment.l || ball.x>segment.r || ball.y<segment.t || ball.y>segment.b) continue;
      const dx=ball.x-segment.x, dy=ball.y-segment.y;
      const q=clamp((dx*segment.dx+dy*segment.dy)*segment.inv,0,1);
      const hx=dx-q*segment.dx, hy=dy-q*segment.dy;
      const d2=hx*hx+hy*hy;
      if (d2>=R*R) continue;
      const d=Math.sqrt(d2)||1, nx=hx/d, ny=hy/d;
      ball.x+=nx*(R-d); ball.y+=ny*(R-d);
      const close=-(ball.vx*nx+ball.vy*ny);
      if (close<=0) continue;
      direct=-1;
      const kick=close*(close>85?1.68:1);
      const {vx,vy}=ball;
      ball.vx+=nx*kick; ball.vy+=ny*kick;
      if(matchH||onImpact)impact('wall',rails.indexOf(segment),vx,vy,close);
      if (close>190) emit('wall',close/1500,undefined,0.064);
    }
  }

  function collidePost(post,type,i) {
    const hx=ball.x-post.x, hy=ball.y-post.y, d2=hx*hx+hy*hy;
    const gap=post.r+R;
    if (d2>=gap*gap) return;
    const d=Math.sqrt(d2), nx=d?hx/d:0, ny=d?hy/d:1;
    ball.x+=nx*(gap-d); ball.y+=ny*(gap-d);
    const close=-(ball.vx*nx+ball.vy*ny);
    if (close<=0) return;
    direct=-1;
    const active=!(quietUntil[i===undefined?type:type+i]>time);
    // A spent calyx still gives the full kick. Only its sound and art change.
    const rebound=active ? clamp(0.70*close+495,710,1440) : close*0.54;
    const {vx,vy}=ball;
    ball.vx+=nx*(close+rebound); ball.vy+=ny*(close+rebound);
    if(matchH||onImpact)impact(type,i,vx,vy,close);
    if (!active) return;

    const hit=emit(type,Math.max(0.42,close/1250),i,0.14);
    if(pillars&&type==='bumper'){
      hit.post=post;
      if(openBuds&(1<<i))hit.spent=true;
    }
  }

  function crossHeart(x,y,returnRail) {
    // The iris is a 360° entry sensor. A real stroke after opening arms
    // the ball, independently of the clean-flight flag used by the magnet.
    const dx=ball.x-x,dy=ball.y-y,dist=dx*dx+dy*dy;
    const rx=x-HEART.x,ry=y-HEART.y;
    if(!dist||rx*rx+ry*ry<=HEART.r**2)return; // no score on exit
    const u=unit(-(rx*dx+ry*dy)/dist);
    if((rx+u*dx)**2+(ry+u*dy)**2<=HEART.r**2){
      if(matchH||onImpact)impact('heart',null,ball.vx,ball.vy);
      direct=-1;heartArmed=false;emit('heart');
      if(returnRail){
        lipReady=false;returnAge=0;
        startPath('return',returnPath);
      }
    }
  }

  function free(dt,input) {
    const {magnet,coil,vine}=SOCKETS;
    // A direct shot is ballistic: the invisible fringe cannot spoil it.
    // Entering the visible flower below still captures and redirects it.
    if (hasMagnet && direct<0 && time>magnetUntil) {
      const dx=magnet.x-ball.x, dy=magnet.y-ball.y, d=Math.hypot(dx,dy);
      if (d>0 && d<235) {
        const force=4200*(1-d/235)*dt/d;
        ball.vx+=dx*force; ball.vy+=dy*force;
      }
    }
    const damp=1-0.078*dt;
    ball.vx*=damp; ball.vy=ball.vy*damp+GRAVITY*dt;
    const startX=ball.x,startY=ball.y;
    ball.x+=ball.vx*dt; ball.y+=ball.vy*dt;
    if(direct>=0&&ball.vy>=0)direct=-1;
    if(matchH && !arrival && ball.y>902 && ball.vy>0){arrival=true;emit('arrival');}
    if(heartArmed){
      crossHeart(startX,startY,input.returnRail);
      if(ball.mode==='return')return;
    }

    if(input.route==='right'&&heartArmed&&entersCreek(startX,startY,ball)){
      if(matchH||onImpact)impact('creek_enter',null,ball.vx,ball.vy);
      emit('creek_enter');
      branch='right';direct=-1;lipReady=false;
      startPath('branch',CREEK_TO_LOTUS,Math.max(760,Math.min(1340,Math.hypot(ball.vx,ball.vy))));
      return;
    }

    // Capture only a directed shot entering the glass mouth. A ball dropping
    // down the side guide rolls past it, rather than scoring by proximity.
    const rx=ball.x-RAMP.x, ry=ball.y-RAMP.y;
    const into=-(0.73*ball.vx+0.68*ball.vy);
    const entry=rx>-28 && ry>-24 && rx*rx+ry*ry<(RAMP.r+R)**2 &&
        into>300 && ball.vx<110 && ball.vy<155;
    const pull=!entry && lipReady && hasMagnet && magneticLip(rx,ry,ball.vx,ball.vy,dt);
    if (entry||pull) {
      if(matchH&&first){first=false;events.push({type:'first_contact',kind:'ramp',x:ball.x,y:ball.y});}
      if(!matchH&&input.route==='left'){
        if(matchH||onImpact)impact('root_return',null,ball.vx,ball.vy);
        emit('root_return');
        branch='left';direct=-1;lipReady=heartArmed=false;
        startPath('branch',ROOT_RETURN,640+240*unit(into/MAX_SPEED));
        return;
      }
      if(matchH||onImpact)impact('ramp',null,ball.vx,ball.vy);
      if(pull)emit('pull');
      direct=-1;lipReady=false;
      const power=unit(into/MAX_SPEED);
      emit('ramp'); startPath('ramp',rampPath,1140+320*power,power); return;
    }

    // Two constraint sweeps avoid edge jitter at seams, notably when a
    // returning flipper meets a side guide. Separating contacts never kick.
    for (let pass=0; pass<2; pass++) {
      collideRails();
      if(pillars){
        for(const post of pillars.state.posts)collidePost(post,'bumper',post.i);
      }else if (ball.y<430) for (let i=0; i<3; i++) collidePost(BUMPERS[i],'bumper',i);
      if (hasCoil) collidePost(coil,'coil');
      if (ball.y>880) { collideFlipper(0); collideFlipper(1); }
    }

    // The flower is a magnetic field, not another solid post. It catches
    // the sphere and releases it diagonally. A rising shot carries its
    // lift through the field to the left ramp. A falling ball loses that
    // energy and feeds back toward the opposite bat instead.
    if (hasMagnet && time>magnetUntil &&
        (ball.x-magnet.x)**2+(ball.y-magnet.y)**2 < (magnet.r+0.5*R)**2) {
      direct=-1;
      magnetUntil=time+2.65;
      const {vx,vy}=ball;
      const hit=emit('magnet');
      if(state.magnetReady){
        // A shallow ballistic skip off the opposite side rail. Account for
        // drag/gravity over ~0.6s, never track or magnetize the paddle.
        ball.vx=(105-ball.x)*(1/.6+.04);
        ball.vy=(830-ball.y)*(1/.6+.04)-419;
        lipReady=false;
        hit.cradle=true;
        cancelHold();
      }else{
        const bias=clamp(ball.vx/1500,-1,1);
        const drive=clamp(-ball.vy/900,0,1);
        ball.vx=-860-420*drive+120*bias;
        ball.vy=-205-385*drive-180*bias;
      }
      if(matchH||onImpact)impact('magnet',null,vx,vy);
    }
    // As a short ball-saving leaf lifts from the lower gutter, its first
    // contact redirects an untouched launch to the right paddle. No lock-on
    // in flight and no reuse after a real paddle contact or a first feed.
    if (feedArmed&&ball.y>=vine.y&&ball.vy>0&&Math.abs(ball.x-DRAIN.x)<105) {
      const {vx,vy}=ball;
      feedArmed=false;
      direct=-1;lipReady=heartArmed=false;
      ball.vx=(735-ball.x)*1.01;
      ball.vy=-850;
      if(matchH||onImpact)impact('launch_feed',null,vx,vy);
      emit('launch_feed');resetDwell();
    }
    if (ball.y>=vine.y && hasVine && input.shield && !vineUsed && ball.vy>0) {
      const {vx,vy}=ball;
      // Arc over the flipper tips to the side return, below the ramp.
      // The vine buys another shot; it's not itself a scoring shot.
      direct=-1;lipReady=false;vineUsed=true;
      if(polish){
        // Ballistic landing by the right hinge. Compensate for where the
        // vine was struck, not where the player is holding the flipper.
        ball.vx=144+(vine.x-ball.x)*1.15;ball.vy=-1020;
        magnetUntil=Math.max(magnetUntil,time+2.65);
      }else{ball.vy=-1010;ball.vx=ball.x>vine.x?-420:420;}
      if(matchH||onImpact)impact('vine',null,vx,vy);
      emit('vine');
    }
    if (ball.y>=DRAIN.y) {
      direct=-1;lipReady=false;
      const {vx,vy}=ball;
      ball.mode='drained'; ball.vx=ball.vy=0;
      if(matchH||onImpact)impact('drain',null,vx,vy);
      emit('drain'); return;
    }

    const v=Math.hypot(ball.vx,ball.vy);
    if (v>MAX_SPEED) { ball.vx*=MAX_SPEED/v; ball.vy*=MAX_SPEED/v; }
    // Don't spoil a legitimate catch on a raised bat. A ball marooned in
    // the same 40 px pocket for 2s gets a small mechanical table nudge.
    const held=(input.left && ball.x<435 || input.right && ball.x>610) && ball.y>915;
    if (held || (ball.x-slowX)**2+(ball.y-slowY)**2>1600) resetDwell();
    else if (time-slowAt>2.1 && time-assistedAt>2.1) {
      direct=-1;lipReady=false;
      const {vx,vy}=ball;
      ball.vx=ball.x<520?530:-530; ball.vy=-670;
      if(matchH||onImpact)impact('rescue',null,vx,vy);
      assistedAt=time; resetDwell(); emit('rescue');
    }
  }

  function step(seconds=STEP,input=idleInput) {
    flips.length=0;
    events=[];
    if (!(seconds>0) || !Number.isFinite(seconds) || ball.mode==='drained') return events;
    pillars?.advance(Math.min(seconds,1/15),ball);
    openBuds=input.lit??0;
    aperture=polish&&input.heart===true;
    if(!aperture){direct=-1;heartArmed=false;}
    hasCoil=!!input.modules?.includes('coil');
    hasMagnet=!!input.modules?.includes('magnet');
    hasVine=!!input.modules?.includes('vine');
    // Only deliberate holds divert a shot. A tap (even in one-hand mode)
    // preserves the original ramp route. Cooldown never shows a false cue.
    if(polish&&hasMagnet&&input.left&&ball.mode!=='ready'){
      heldTime=Math.min(.18,heldTime+Math.min(seconds,1/15));
    }else cancelHold();
    // At 120 Hz the worst relative translation of tip + moving ball is
    // < 12px per substep: well below R. Never fast-forward an unbounded dt.
    const count=Math.ceil(Math.min(seconds,1/15)*360), dt=Math.min(seconds,1/15)/count;
    for (let n=0; n<count; n++) {
      substep=n;
      time+=dt;
      state.magnetReady=heldTime>=.18&&time>magnetUntil;
      moveFlippers(dt,input);
      if (ball.mode==='ready') ball.y=LAUNCH.y+48*unit(input.power);
      else if (ball.mode==='free') free(dt,input);
      else if (ball.mode==='return') rideReturn(dt);
      else if (ball.mode==='branch') rideBranch(dt);
      else if (ball.mode==='launch' || ball.mode==='ramp') ride(dt);
      if (ball.mode==='drained') break;
    }
    return events;
  }

  // A companion waits in the plunger state so its flippers are already
  // synchronized before it emerges. No re-entry once in free play.
  function releaseAt(x,y,vx,vy) {
    if(ball.mode!=='ready')return;
    Object.assign(ball,{x,y,vx,vy,mode:'free',progress:0});
    resetDwell();
  }
  park();
  // Read the same lockout used for capture, including the rescue-vine extension.
  const flowerRest=()=>Math.max(0,magnetUntil-time);
  function rootFromHit(){if(!matchH||ball.mode!=='free')return;
    const {x,y}=ball;const off=pillars.state.layout===1?34:0;
    branch='left';first=heartArmed=false;arrival=false;
    state.hRoot=track([[x,y],[x-47,y-19],[218,640],[158,739],[173,819],[230+off,880]]);startPath('branch',state.hRoot,790);}
  const openingLeaf=()=>feedArmed&&ball.mode==='free'&&ball.y>1010&&ball.vy>0&&Math.abs(ball.x-DRAIN.x)<175;
  return { state, pillars, rootFromHit, flowerRest, openingLeaf, park, launch, step, flips, cancelHold, ...(paired?{releaseAt}:{}) };
}
