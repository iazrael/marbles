import {R, HEART, STEP} from '../src/contract.js';
const circle=(c,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);};
export const twinsArt={
  inlay(){},
  foreground(c,Y,light,f){
    const a=f.attempt,b=a.dew, t=(a.tick-a.hatchAt)*STEP;
    if(!a.result&&a.hatchAt>=0&&b.mode!=='drained'){
      const x=b.x,y=Y(b.y);
      c.save();c.translate(x,y);
      const g=c.createRadialGradient(-6,-8,1,0,0,R);
      g.addColorStop(0,'#f5ffff');g.addColorStop(.32,'#a9fcf2');g.addColorStop(.73,'#55b7bb');g.addColorStop(1,'#144b61');
      circle(c,0,0,R);c.fillStyle=g;c.fill();c.strokeStyle='#cbfff2';c.lineWidth=2.2;c.stroke();
      circle(c,-6,-7,3);c.fillStyle='#fff';c.fill();c.restore();
    }
    const rescue=(a.tick-a.rescueAt)*STEP;
    if(a.hatchAt>=0&&t<.55)light('#a7f4e4',520,Y(730),103,100,(1-t/.55)*.7);
    if(a.rescueAt>=0&&rescue<.65){
      const survivor=a.rescueBy===0?a.ball:a.dew;
      const saved=a.rescueBy===0?a.dew:a.ball;
      for(const p of [survivor,saved]){
        light('#9cfff3',p.x,Y(p.y),82,65,(1-rescue/.65)*.62);
        if(!f.reducedMotion){
          c.save();circle(c,p.x,Y(p.y),24+76*rescue);
          c.strokeStyle='rgba(195,255,226,'+Math.max(0,1-rescue/.65)+')';c.lineWidth=2;c.stroke();c.restore();
        }
      }
    }
    if(a.hearts){
      const age=(a.tick-a.firstAt)*STEP;
      const won=a.result==='pair';
      light(won?'#fff1bd':'#e3fff0',HEART.x,Y(HEART.y),won?182:100,won?152:95,won?.76:.44);
      if(won)for(let i=0;i<13;i++){
        const r=f.reducedMotion?60:27+Math.min(age,.75)*78,ang=i*2.4;
        light(i%2?'#affff1':'#ffe1a0',HEART.x+r*Math.cos(ang),Y(HEART.y)+r*.68*Math.sin(ang),11,11,.72);
      }
    }
  }
};
