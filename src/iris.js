// Recessed brass diaphragm. The housing sits flush with the painted floor;
// its gold inner bevel is the exact ball-centre sensor, not a solid post.
import { HEART, BUMPERS, RAMP } from './contract.js';

const TAU=2*Math.PI;
const clamp=u=>Math.max(0,Math.min(1,u));
const patina=['#172824','#407467','#142f29','#12251d'];
const metal=['#4a2a17','#f7cc84','#865228','#49351c','#d8a965','#3c2417'];
const enamel=['#1d2720','#835133','#d29549','#8a4822','#331f13'];

function shades(g,colors){
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g;
}
function disc(c,r,paint,stroke,width=1){
  c.beginPath();c.arc(0,0,r,0,TAU);
  if(paint){c.fillStyle=paint;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function blade(c,i,u){
  c.save();
  c.rotate(i*TAU/8);
  // Blades swing around fixed rivets, rather than scaling up in place.
  c.translate(65,0);
  c.rotate(-1.61*u);
  c.beginPath();c.moveTo(2,-7);
  c.bezierCurveTo(-9,-26,-47,-26,-65,0);
  c.bezierCurveTo(-47,-6,-38,26,-8,13);
  c.quadraticCurveTo(4,8,2,-7);c.closePath();
  c.fillStyle=shades(c.createLinearGradient(-34,-19,-39,18),i%2?enamel:patina);
  c.fill();c.strokeStyle='#392718';c.lineWidth=3.5;c.stroke();
  c.strokeStyle='#f7c67cb0';c.lineWidth=1.6;c.stroke();
  c.beginPath();c.moveTo(-58,-1);c.quadraticCurveTo(-37,-12,-10,-3);
  c.strokeStyle='#fbe3ae9e';c.lineWidth=1.7;c.stroke();
  disc(c,5.8,'#4d321c','#e9be77',1.5);
  disc(c,2.8,'#dec390');
  c.restore();
}

// A brass ripple gathers around the whole recess. It indicates the open
// target, not an approach direction. Keep it under the housing and the ball.
function drawHeartCue(c,time,reducedMotion,r){
  c.save();
  if(reducedMotion){
    disc(c,r+30,null,'#4a2a17',8);
    disc(c,r+30,null,'#f7cc84',3.5);
  }else{
    const cycle=time*.76%1;
    for(const offset of [0,.46]){
      const phase=(cycle+offset)%1;
      const radius=r+99-88*(1-(1-phase)**1.35);
      const energy=Math.sin(Math.PI*phase);
      c.globalAlpha=.42*energy;
      disc(c,radius,null,'#4a2a17',8);
      c.globalAlpha=.78*energy;
      disc(c,radius,null,'#d8a965',4);
      c.globalAlpha=.72*energy;
      disc(c,radius-2,null,'#f7cc84',1.6);
    }
  }
  c.restore();
}

export function iris(c,Y,light,f,age){
  const {x,y,r}=HEART;
  const active=f.heartOpen>0;
  const bloom=age>=0&&age<.78&&!f.reducedMotion;
  const u=active?(f.reducedMotion?Number(f.heartOpen===1):f.heartOpen):bloom?clamp((.78-age)/.36):0;
  const intensity=f.reducedMotion?1:.9+.1*Math.cos(f.time*3);
  c.save();c.translate(x,Y(y));
  if(active&&u===1&&f.phase==='playing')drawHeartCue(c,f.time,f.reducedMotion,r);
  if(!u)c.globalAlpha=.79;
  const bevel=shades(c.createLinearGradient(-44,-62,47,69),metal);
  disc(c,r+12,bevel,'#131d18',3);
  disc(c,r+8,'#102820','#75451d',1.5);
  disc(c,r+3,'#0e201d','#bf9656',1.8);
  if(u){
    // Faceted amber lens, a narrow dark moat and reflected window bars.
    disc(c,r,shades(c.createRadialGradient(-12,-14,3,0,0,r),
      ['#fffada','#f7bf4f','#b76013','#522514','#18241d']),'#ffe8a0',3);
    for(let i=0;i<12;i++){
      c.rotate(TAU/12);
      c.beginPath();c.moveTo(0,0);c.lineTo(39,-11);c.lineTo(44,5);c.closePath();
      c.fillStyle=i%2?'#ffedb156':'#9e470c40';c.fill();
    }
    disc(c,18,'#fff0a6','#fff8d0',2);
  }
  for(let i=0;i<8;i++){
    const t=clamp((u-.028*i)/.804);
    blade(c,i,t*t*(3-2*t));
  }
  if(!u){
    disc(c,14,bevel,'#2a1a0e',2.4);
    disc(c,8,'#163e35','#e7b364',1.7);
  }
  // Each independent lamp has a matching inlay, even while recessed.
  const count=f.lampCount??3;
  for(let i=0;i<count;i++){
    const a=(i-(count-1)/2)*.55-Math.PI/2;
    c.save();c.translate(84*Math.cos(a),84*Math.sin(a));
    const lit=f.lit&(1<<i);
    disc(c,7,lit?'#ffe58a':'#19352f','#cc9f61',2);
    if(lit)light('#ffa43c',0,0,25,25,.57);
    c.restore();
  }
  if(u){
    c.globalCompositeOperation='lighter';
    light('#ffb343',0,0,108,106,intensity*u*.49);
    if(active&&u===1)disc(c,r,null,'#fdc759',3);
    if(bloom){
      const progress=1-(1-age/.78)**3;
      c.globalAlpha=1-progress;
      disc(c,r+progress*210,null,'#ffea9f',5);
      disc(c,r+progress*135,null,'#efaa4c',2);
    }
  }
  c.restore();
}

export function teaching(c,Y,light,hint){
  if(!hint?.polish||!hint.target)return;
  const lamp=hint.target==='lamp';
  c.save();c.globalCompositeOperation='lighter';
  // Open chevrons outside the objective; never paint the lit centres.
  for(const p of lamp?BUMPERS:[RAMP]){
    const y=Y(p.y)-(lamp?14:0);
    c.save();c.translate(p.x,y);c.scale(1,lamp?.83:1);
    light('#ffb64e',0,0,109,90,.19*hint.glow);
    for(const a of [0,Math.PI]){
      c.beginPath();c.arc(0,0,p.r+14,a-.57,a+.57);
      c.globalAlpha=hint.glow;c.strokeStyle='#ffe4a1';c.lineWidth=5;c.stroke();
    }
    c.restore();
  }
  c.restore();
}

// A rolling meniscus catches the same bands of window light on both sides.
// Use a complete soft wave, not aiming marks pointing to an entry direction.
function ripple(c,r,strength){
  if(strength<=.001)return;
  c.save();
  c.globalAlpha=strength;
  const crest=shades(c.createRadialGradient(0,0,r-8,0,0,r+8),
    ['#14382d00','#17281f72','#ffda83e6','#ffdb8238','#fff0ab00']);
  disc(c,r,null,crest,16);
  for(const a of [-2.67,.47]){
    c.beginPath();c.arc(0,0,r,a-.28,a+.28);
    c.strokeStyle='#fff1c7bd';c.lineWidth=2.4;c.stroke();
  }
  c.restore();
}

// A thin brass lip marks the sensor. Petal tips and the gathering wave
// are decorative: neither changes the capture radius nor lights it early.
export function nightLily(c,Y,light,images,f,age){
  const {x,y,r}=HEART;
  const ready=f.heartOpen===1;
  const won=age>=0&&age<.68&&!f.heartOpen;
  const reduced=f.reducedMotion;
  const reveal=won?clamp((.68-age)/.26):f.heartOpen;
  const u=reduced?Number(ready||won):reveal*reveal*(3-2*reveal);
  const flush=won?(reduced?1:Math.sin(Math.PI*age/.68)):0;
  c.save();c.translate(x,Y(y));
  light('#061510',3,11,132,110,.94);
  if(ready&&f.phase==='playing'){
    if(reduced)drawHeartCue(c,f.time,true,r+14);
    else for(const offset of [0,.48]){
      const t=(f.time*.77+offset)%1;
      ripple(c,96+86*(1-t)**1.3,Math.sin(Math.PI*t));
    }
  }
  if(won&&!reduced)ripple(c,94+66*(1-(1-age/.68)**2),flush*.85);
  const rim=shades(c.createLinearGradient(-47,-56,44,62),metal);
  disc(c,r+14,rim,'#12211a',2.5);
  disc(c,r+10,'#102721');
  if(u>0){
    c.save();
    // A second whorl only shows on a scored heart. It unfurls underneath
    // the first, then folds away as the aperture goes dark.
    if(flush){
      const a=111+10*flush;
      c.save();c.rotate(Math.PI/8);c.globalAlpha=flush;
      c.drawImage(images['heart-bloom'],-a,-a,a*2,a*2);c.restore();
    }
    c.globalAlpha=clamp(u*3);
    const size=84+26*u;
    c.rotate((1-u)*-.41+.22*flush);
    c.drawImage(images['heart-bloom'],-size,-size,2*size,2*size);
    c.restore();
    if(ready){
      disc(c,r,null,'#653513a0',4.5);
      disc(c,r,null,'#ffe3a2',2.5);
      // A reflection low inside a dark well, never a floating gold ball.
      light('#ff8d2f',0,29,36,15,reduced?.44:.42+.18*Math.sin(f.time*4));
    }
    if(won){
      c.save();c.globalCompositeOperation='lighter';
      light('#ff921f',0,0,134,122,u*.75);
      light('#ffd366',0,0,61,61,u);
      if(!reduced){
        for(let i=0;i<8;i++){
          c.rotate(TAU/8);
          const dist=68+57*(1-(1-age/.68)**3);
          light('#ffedb5',dist,0,14,8,flush);
        }
      }
      c.restore();
    }
  }
  if(u<1){
    c.save();
    c.globalAlpha=1-u**3;
    c.rotate(.67*u);
    const a=93*(1-.60*u);
    c.drawImage(images['heart-bud'],-a,-a,2*a,2*a);
    c.restore();
  }
  // Low-profile progress lights stay outside the unopened petal tips.
  const count=f.lampCount??3;
  for(let i=0;i<count&&u<1;i++){
    const a=(i-(count-1)/2)*.42-Math.PI/2;
    c.save();c.globalAlpha=1-u;
    c.translate(92*Math.cos(a),92*Math.sin(a));
    const lit=f.lit&(1<<i);
    disc(c,7,lit?'#ffe58a':'#19352f','#cc9f61',2);
    if(lit)light('#ffa43c',0,0,25,25,.57);
    c.restore();
  }
  c.restore();
}
