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

// Rising inlaid light, not a predicted trajectory. It points into the same
// bezel the solver uses, stays below the ball, and never pulses the screen.
function drawHeartCue(c,Y,light,f,r){
  const bottom=HEART.y+r;
  const rise=235;
  const cycle=f.reducedMotion?0:f.time*.84%1;
  c.save();
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const u=(i+.50)/4.5;
      const x=HEART.x+side*(29+78*u*u), y=Y(bottom+4+rise*u);
      const phase=(cycle+i*.16)%1;
      const pulse=f.reducedMotion?0:Math.pow(Math.sin(Math.PI*phase),6);
      const glow=f.reducedMotion?.76:.62+.38*pulse;
      const wing=12+u*4, lift=8+u*2;
      c.globalAlpha=1;
      light('#ffb343',x,y,38,26,.13+.46*pulse);
      c.beginPath();
      c.moveTo(x-wing,y+lift);c.lineTo(x-side*3,y-lift);c.lineTo(x+wing,y+lift);
      c.globalAlpha=.75;c.strokeStyle='#261d12';c.lineWidth=8;c.stroke();
      c.globalAlpha=glow;c.strokeStyle=pulse>.7?'#fff4c7':'#eab171';c.lineWidth=3.6;c.stroke();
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
  if(active&&u===1&&f.phase==='playing'&&!f.drill)drawHeartCue(c,Y,light,f,r);
  c.save();c.translate(x,Y(y));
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
  // Three inlays wake up as each lamp is lit.
  for(let i=0;i<3;i++){
    const a=(i-1)*.55-Math.PI/2;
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
