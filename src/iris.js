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

// Broad highlights, broken by the millimetre-scale surface texture.
// Rings are local to the pond and remain centred on the capture point.
function pondRipple(c,r,strength){
  if(strength<=.001)return;
  c.save();
  c.globalAlpha=strength;
  c.scale(1,.80);
  disc(c,r,null,'#18493d66',4.9);
  disc(c,r-1,null,'#c0ead6b0',2.3);
  for(const a of [-2.50,.47]){
    c.beginPath();c.arc(0,0,r-1,a-.28,a+.28);
    c.strokeStyle='#e3f5d8d9';c.lineWidth=2.5;c.stroke();
  }
  c.restore();
}

export function nightLily(c,Y,light,images,f,age){
  const {x,y,r}=HEART;
  const ready=f.heartOpen===1;
  const reduced=f.reducedMotion;
  const won=age>=0&&age<(reduced?.77:1.02)&&!f.heartOpen;
  const reveal=won?1:f.heartOpen;
  const u=reduced?Number(ready||won):reveal*reveal*(3-2*reveal);
  c.save();c.translate(x,Y(y));
  // Always draw the same shallow-water bed. The leaf cover changes, not
  // the position, shape, or brightness of the floor and its reflection.
  const a=118;
  c.drawImage(images['heart-bloom'],-a,-a,a*2,a*2);
  if(u<1){
    c.save();c.globalAlpha=1-u;
    c.translate(-12*u,-12*u);c.scale(1-.24*u,1-.24*u);
    const b=111;
    c.drawImage(images['heart-bud'],-b,-b,b*2,b*2);
    c.restore();
  }
  if(ready){
    // Reduced motion preserves the visual affordance in the rest frame.
    if(reduced||f.phase!=='playing')pondRipple(c,r*.83,.83);
    else for(const offset of [0,.49]){
      const t=(f.time*.82+offset)%1;
      pondRipple(c,r*(1.06-.73*t),.87*Math.sin(Math.PI*t));
    }
  }
  if(won){
    // The hit opens an actual cup of petals, then spreads it onto the pool
    // surface. This is drawn under the active ball and never gates input.
    const smooth=v=>{const t=clamp(v);return t*t*(3-2*t);};
    const alpha=reduced?1:1-smooth((age-.68)/.34);
    if(reduced)pondRipple(c,r*.88,.47);
    else{
      for(const offset of [0,.12]){
        const t=(age-offset)/.57;
        if(t>=0&&t<1)pondRipple(c,r*(.24+1.16*(1-(1-t)**2)),.75*(1-t));
      }
    }
    const spread=reduced?1:smooth((age-.12)/.24);
    const lift=reduced?1:smooth((age-.037)/.14);
    const art=(id,w,h,a)=>{
      if(!images[id]||a<=.001)return;
      c.save();c.globalAlpha=a*alpha;
      c.drawImage(images[id],-w/2,-h/2+8,w,h);
      c.restore();
    };
    art('water-lily-bud',139*lift,154*lift,lift*(1-spread));
    art('water-lily',173+37*spread,201+9*spread,spread);
  }
  c.restore();
}
