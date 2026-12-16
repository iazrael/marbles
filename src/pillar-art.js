// Flowers share the solver's bumper anchors without painting a mechanical housing.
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
  // readable over both pale petals and the cool skylight reflection.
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
    // in its visual anchor, even when two strikes arrive on adjacent frames.
    const bounce=-.15*Math.sin(hit*Math.PI*2.6)*(1-hit);
    const rise=1-.28*(1-emerge)**3+.064*Math.sin(Math.PI*emerge);
    c.save();
    c.translate(p.x,Y(p.y));c.scale(k,k);
    // A diffuse, slightly offset shadow seats the plant without drawing a base.
    light('#071b14',3,17,64,47,.75);
    c.save();
    c.translate(0,-5+(1-rise)*41-27*bounce);
    c.scale(rise*(1-bounce*.34),rise*(1+bounce));
    c.rotate([-.13,.09,.17,-.055,.045][p.i]??0);
    if(p.i%2)c.scale(-1,1);
    if(!lit||spread<.58){
      const fold=lit?1-.13*smooth(spread/.58):1;
      c.drawImage(images.bud,-57*fold,-57*fold,114*fold,114*fold);
    }
    if(lit){
      const radius=60*(.57+.43*smooth(spread)+.13*Math.sin(spread*Math.PI));
      c.drawImage(images.blossom,-radius,-radius,2*radius,2*radius);
    }
    c.restore();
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
    c.save();
    for(let i=adding?from.length:0;i<to.length;i++){
      const p=to[i],a=from[i]??p;
      const x=a.x+(p.x-a.x)*u;
      const y=Y(a.y)+(Y(p.y)-Y(a.y))*u;
      const r=12+24*u;
      c.globalAlpha=.38+.34*Math.sin(Math.PI*u);
      ellipse(c,x,y,r,r*.53,null,'#9ad0be',2.2);
      ellipse(c,x,y,r*.61,r*.32,null,'#d0e7d5',1.5);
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
