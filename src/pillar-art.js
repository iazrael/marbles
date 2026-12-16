// The portraits sit over real contacts. Only posts in the live rack get a
// brass foot. Submerged roots can wait indefinitely for ball clearance.
const TAU=2*Math.PI;
const clamp=t=>Math.max(0,Math.min(1,t));
function smooth(value){
  const t=clamp(value);
  return t*t*(3-2*t);
}

function ellipse(c,x,y,rx,ry,fill,stroke,width=1){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}

function dew(c,u){
  // A pair of asymmetric, ballistic drops. A dark lower lip keeps them
  // readable over both golden petals and the cool skylight reflection.
  c.save();
  c.globalAlpha=1-smooth((u-.52)/.48);
  for(const sign of [-1,1]){
    const x=sign*(26+u*(sign<0?65:49));
    const y=-20-u*(sign<0?136:191)+u*u*175;
    const r=sign<0?5.5:4.2;
    ellipse(c,x,y,r,r*1.13,'#549a90','#10453c',1.6);
    ellipse(c,x-1,y-2,r*.66,r*.54,'#f3ffef');
  }
  c.restore();
}

export function createGarden(c,Y,light,images){
  let raised,opened,oldCount,oldLit;
  function reset(){
    raised=Array(5).fill(-100);opened=Array(5).fill(-100);
    oldCount=null;oldLit=0;
  }
  reset();

  // Local units are relative to a radius-53 portrait, not CSS pixels.
  function flower(p,f,age){
    const k=p.r/53,lit=!!(f.lit&(1<<p.i));
    const emerge=f.reducedMotion?1:clamp((f.time-raised[p.i])/.21);
    const spread=f.reducedMotion?1:clamp((f.time-opened[p.i])/.16);
    const hit=f.reducedMotion?1:clamp(age/.28);
    // A short compression before the spring releases; no elastic wobble
    // in the metal foot, even when two strikes arrive on adjacent frames.
    const bounce=-.15*Math.sin(hit*Math.PI*2.6)*(1-hit);
    const rise=1-.28*(1-emerge)**3+.064*Math.sin(Math.PI*emerge);
    c.save();
    c.translate(p.x,Y(p.y));c.scale(k,k);
    light('#010e0b',5,25,89,57,.94);
    ellipse(c,0,23,50,33,'#081b17cc');
    const brass=c.createLinearGradient(-47,0,49,4);
    for(const [u,col] of [[0,'#402410'],[.16,'#bd7c3d'],[.33,'#ffe3a3'],[.53,'#72431c'],[.86,'#e6b16a'],[1,'#3f2411']]){
      brass.addColorStop(u,col);
    }
    ellipse(c,0,16,49,33,brass,'#342119',3);
    ellipse(c,0,11,49,34,'#102e26',brass,3);
    light(lit?'#ff9018':'#4ccdaf',0,36,54,31,lit?.85:.24);
    // A damped stretch from the foot; the foot itself never leaves the sensor.
    c.save();
    c.translate(0,-5+(1-rise)*41-27*bounce);
    c.scale(rise*(1-bounce*.34),rise*(1+bounce));
    c.rotate((p.i%3-1)*.074);
    if(!lit||spread<.58){
      const fold=lit?1-.13*smooth(spread/.58):1;
      c.drawImage(images.bud,-57*fold,-57*fold,114*fold,114*fold);
    }
    if(lit){
      const radius=60*(.57+.43*smooth(spread)+.13*Math.sin(spread*Math.PI));
      c.drawImage(images.blossom,-radius,-radius,2*radius,2*radius);
    }
    c.restore();
    c.globalCompositeOperation='lighter';
    if(lit){
      light('#ff9d20',0,0,88,81,.21+(1-hit)*.32);
      light('#ffd965',0,-6,32,28,.41);
      light('#f8a131',0,47,48,25,.49);
    }else if(!f.reducedMotion){
      const shine=Math.max(0,Math.cos(f.time*1.87-p.i*.94))**16;
      light('#ddfff3',-13,-24,14,13,shine*.58);
    }
    c.globalCompositeOperation='source-over';
    if(hit<1)dew(c,hit);
    c.restore();
  }

  function roots(f,motion){
    const {from,to,adding}=motion;
    const t=f.reducedMotion?1:motion.progress;
    if(!adding&&t<.32){
      // Only the petals fold back into the water, no raised housings.
      const d=smooth(t/.32);
      for(const p of from){
        c.save();c.globalAlpha=1-d;
        const r=p.r*(1-.45*d);
        c.drawImage(images.blossom,p.x-r,Y(p.y)-r+18*d,2*r,2*r*(1-.87*d));
        c.restore();
      }
    }
    const u=smooth((t-.09)/.84);
    c.save();c.globalCompositeOperation='lighter';
    for(let i=adding?from.length:0;i<to.length;i++){
      const p=to[i],a=from[i]??p;
      const x=a.x+(p.x-a.x)*u;
      const y=Y(a.y)+(Y(p.y)-Y(a.y))*u;
      const r=12+24*u;
      light('#8ce7c3',x,y,54,37,.28+.36*Math.sin(Math.PI*u));
      ellipse(c,x,y,r,r*.53,null,'#91eddebc',2.8);
      ellipse(c,x,y,r*.61,r*.32,null,'#fff1bba6',2);
    }
    c.restore();
  }

  function draw(f,hits){
    const {posts,motion}=f.pillars;
    if(motion)roots(f,motion);
    for(const p of posts){
      // A shuffle retracts the whole rack. Additions keep the originals
      // planted; the solver alone decides the frame a new bud may rise.
      if(oldCount!==null&&p.i>=oldCount)raised[p.i]=f.time;
      if((f.lit&~oldLit)&(1<<p.i))opened[p.i]=f.time;
      flower(p,f,f.time-hits[p.i]);
    }
    oldCount=posts.length;
    oldLit=f.lit;
  }
  return {draw,reset};
}
