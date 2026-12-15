// Extract the actual bronze housing and enamel cap at source resolution once.
// Its coordinate origin (451,335) is the collision centre, not the enamel top.
export function lampCutout(plate){
  const cut=document.createElement('canvas');
  cut.width=116;cut.height=106;
  const b=cut.getContext('2d');
  b.translate(-393,-289);
  b.beginPath();
  b.ellipse(450,326,55.5,32.5,0,0,2*Math.PI);
  b.moveTo(487,368);b.ellipse(450,368,37,21,0,0,2*Math.PI);
  b.rect(417,335,66,35);b.clip();
  b.drawImage(plate,0,0);
  return cut;
}

const smooth=t=>t*t*(3-2*t);
const tau=2*Math.PI;
export function drawPillars(c,Y,light,cap,f){
  const {posts,motion}=f.pillars;
  const lit=i=>!!(f.lit&(1<<i));
  function disc(x,y,r,col,flat=.65){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,r,r*flat,0,0,tau);c.fill();
  }
  function housing(x,y,r,rise=1){
    const k=r/53;
    disc(x,Y(y)+14*k,r*1.2,'#07151099');
    const h=106*k*rise;
    c.drawImage(cap,x-58*k,Y(y)+60*k-h,116*k,h);
  }
  c.save();
  if(motion){
    // Collapse, slide as flat reflections beneath the glass, then latch.
    // No raised target is shown while a ball is blocking the new sockets.
    const {from,to,progress}=motion;
    const t=f.reducedMotion?1:progress;
    if(t<.22){
      for(const p of from)housing(p.x,p.y,p.r,1-.93*smooth(t/.22));
    }
    const u=smooth(Math.max(0,Math.min(1,(t-.12)/.82)));
    for(const [n,p] of to.entries()){
      const a=from.length===3?from[p.i]:from[n];
      const x=a.x+(p.x-a.x)*u;
      const y=Y(a.y)+(Y(p.y)-Y(a.y))*u;
      const glow=Math.sin(u*Math.PI);
      const color=lit(p.i)?'#ffc457':'#8ee4ce';
      c.save();c.globalCompositeOperation='lighter';
      light(color,x,y,53,38,.26+.37*glow);
      c.beginPath();c.ellipse(x,y,20+8*u,11+5*u,0,0,tau);
      c.strokeStyle=color;c.lineWidth=2.2;c.stroke();
      if(glow>.01){
        const q=Math.max(0,u-.19);
        c.beginPath();c.moveTo(a.x+(p.x-a.x)*q,Y(a.y)+(Y(p.y)-Y(a.y))*q);c.lineTo(x,y);
        c.strokeStyle='#ffeab3';c.lineWidth=3*glow;c.stroke();
        disc(x,y,6*glow,'#fffad7');
      }
      c.restore();
    }
  }else{
    for(let n=0;n<posts.length;n+=2){
      const a=posts[n],b=posts[n+1];
      // A short brass bridge and common halo identify the two halves as
      // one electrical circuit. Neither the bridge nor the halo scores.
      c.beginPath();c.moveTo(a.x,Y(a.y)+6);c.lineTo(b.x,Y(b.y)+6);
      for(const [width,color] of [[12,'#211608'],[8,'#a67939'],[3,lit(a.i)?'#fff0a2':'#f5d292']]){
        c.strokeStyle=color;c.lineWidth=width;c.stroke();
      }
      const x=(a.x+b.x)/2,y=(Y(a.y)+Y(b.y))/2+6;
      disc(x,y,7,'#34200b');disc(x,y,5,lit(a.i)?'#fff6b1':'#cd9c58');
      for(const p of [a,b])housing(p.x,p.y,p.r);
    }
  }
  c.restore();
}
