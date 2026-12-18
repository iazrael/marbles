import {BUMPERS, HEART, FLIPPERS, STEP, R} from '../src/contract.js';
import {hatch} from './attempt.js';

const tau=2*Math.PI;
const clamp=n=>Math.max(0,Math.min(1,n));
function ring(c,x,y,r,fill,stroke,width=1,ry=r){
  c.beginPath();c.ellipse(x,y,r,ry,0,0,tau);
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function pane(c,points,fill,stroke,width){
  c.beginPath();c.moveTo(...points[0]);
  for(const p of points.slice(1))c.lineTo(...p);
  if(fill){c.closePath();c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function glass(c,r,tones){
  const g=c.createRadialGradient(-r*.34,-r*.46,1,0,0,r);
  tones.forEach((s,i)=>g.addColorStop(i/(tones.length-1),s));
  return g;
}
const fissures=[
  [[-34,-13],[-15,-6],[-9,-10],[4,1],[9,10],[24,19]],
  [[4,1],[20,-5],[22,-12],[34,-15]],
  [[4,1],[-3,7],[-12,5],[-23,19]]
];
function cap(c,Y,light,f,i){
  const a=f.attempt,b=BUMPERS[i],chosen=i===a.side;
  if(!chosen&&a.side!==null)return;
  const cue=a.cue===i,active=a.side===null;
  const age=(a.tick-a.splitAt)*STEP;
  const pearl=i===0?'#ffda87':'#89ecff';
  c.save();c.translate(b.x,Y(b.y)-15);
  if(i===2)c.scale(-1,1);
  if(active){
    // A pair of lit glass skins sits over the original brass bumpers.
    // The dark fracture and its narrow warm reflection read at phone size.
    const u=f.reducedMotion?1:clamp((a.tick-a.crackAt)/16);
    light(pearl,0,0,cue?110:72,cue?80:58,cue?.98:.44);
    ring(c,0,-1,42,glass(c,40,['#fffdd2','#ffbf56','#9b5311','#482a29']),pearl,3,26);
    c.save();c.scale(u,u);
    for(const line of fissures){
      pane(c,line,null,'#2b1b0f',7);
      c.save();c.translate(0,-2.4);pane(c,line,null,'#fff7d1',2.5);c.restore();
    }
    c.restore();
    if(cue){
      ring(c,0,0,56,null,'#071e23',10,42);
      ring(c,0,0,56,null,pearl,6,42);
      ring(c,0,0,63,null,'#ffffd6',2,48);
      light(pearl,-45,-24,30,30,.86);
    }
  }else{
    ring(c,0,1,43,'#172223','#c48846',4,25);
    ring(c,0,1,36,glass(c,36,['#20373b','#0d1c21','#082733','#479299']),'#855122',2,20);
    for(let j=0;j<9;j++){
      const p=j*tau/9;
      c.save();c.translate(39*Math.cos(p),23*Math.sin(p));c.rotate(p);
      pane(c,[[-8,-5],[0,-10],[4,5],[-4,7]],j%3?'#6babb2':'#dfeacc','#f6dfb1',1.4);
      c.restore();
    }
    if(!f.reducedMotion&&age<.52){
      const u=age/.52;
      light('#b5f8ff',0,-9,122,99,.88*(1-u)**2);
      for(let j=0;j<11;j++){
        const p=j*2.4,r=11+(90+(j*37)%90)*(1-(1-u)**2);
        c.save();c.translate(Math.cos(p)*r,Math.sin(p)*r*.74-72*u+165*u*u);
        c.rotate(p+u*(j%2?-4:5));c.scale(.5+Math.abs(Math.sin(p+u*4))*.65,1);
        c.globalAlpha=clamp((1-u)*1.7);
        pane(c,[[-9,-3],[-2,-10],[11,0],[1,14]],j%2?'#87e6f8bf':'#ffd89dbd','#ffffff',1.8);
        pane(c,[[-2,-10],[2,0],[1,14]],null,'#fff1b4',1.6);
        c.restore();
      }
    }
  }
  c.restore();
}

function dew(c,Y,light,a){
  const b=a.dew;
  if(a.result||a.side===null||b.mode==='drained')return;
  const u=clamp((a.tick-a.splitAt)/hatch);
  const x=b.mode==='ready'?BUMPERS[a.side].x:b.x;
  const y=b.mode==='ready'?Y(BUMPERS[a.side].y)-15+94*u*u:Y(b.y);
  c.save();c.translate(x,y);c.scale(u,u);
  light('#000000',5,21,39,21,.8);light('#65e5ff',0,0,64,64,.54);
  ring(c,0,0,R,glass(c,R,['#edffff','#54dffe','#0795c8','#013551','#1298c6']),'#bdfbff',2.5);
  ring(c,-7,-9,7,'#ffffffed',null,0,4);
  c.beginPath();c.arc(0,0,18,.15,2);c.strokeStyle='#69ebff';c.lineWidth=3;c.stroke();
  c.restore();
}

export const glasswork={
  inlay(c,Y,light,f){
    const a=f.attempt;
    if(a.lit===7)for(const i of [0,2])cap(c,Y,light,f,i);
    if(a.cue!==null){
      const h=FLIPPERS[0];
      c.save();c.translate(h.x,Y(h.y));c.rotate(a.angles[0]);
      const hue=a.cue===0?'#ffda87':'#89ecff';
      const x=a.cue===0?93:169;
      const glow=a.cue===0?'#ff9f12':'#18d9ff';
      light(glow,x,-4,101,65,.98);
      pane(c,[[x-40,-4],[x-25,-16],[x+25,-13],[x+40,-4],[x+25,6],[x-25,8]],'#241c16','#664523',2.8);
      pane(c,[[x-30,-4],[x-21,-11],[x+21,-9],[x+30,-4],[x+21,1],[x-21,3]],glow,hue,2);
      pane(c,[[x-17,-5],[x+15,-5]],null,'#fffbd7',4);
      c.restore();
    }
    if(a.hearts===1||a.hearts===2){
      const {x,y}=HEART;
      const hue=a.hearts===1?'#82edff':'#ffdb84';
      ring(c,x,Y(y),HEART.r-5,null,hue,7);
      light(hue,x,Y(y),72,72,.75);
    }
    if(a.result==='pair'){
      // Iris blossoms echo under the arch; local glints, no full-screen wash.
      const u=f.reducedMotion?1:clamp((144-a.remaining)/80);
      c.save();c.translate(HEART.x,Y(HEART.y));
      for(let i=0;i<12;i++){
        c.rotate(tau/12);
        c.save();c.translate(0,-80);
        c.scale(.32+.68*u,u);
        c.beginPath();c.moveTo(0,0);
        c.bezierCurveTo(-62,-42,-16,-100,0,-136);
        c.bezierCurveTo(22,-102,48,-66,0,0);
        c.fillStyle=i%2?'#8dedf477':'#ffe09293';c.fill();
        c.strokeStyle='#fff5d6';c.lineWidth=2;c.stroke();
        c.restore();
      }
      // Paired jewels take the place of live balls during the blossom.
      c.rotate(-.4+(f.reducedMotion?0:(1-u)*2.2));
      for(const i of [-1,1]){
        c.save();c.translate(i*28,0);
        const tones=i<0?['#ffffff','#c7e5ef','#425260','#e5e7df']:['#ebffff','#49dffe','#0771a3','#103458'];
        ring(c,0,0,R,glass(c,R,tones),'#fffde0',2.5);
        ring(c,-7,-9,6,'#ffffffed',null,0,4);
        c.restore();
      }
      c.restore();
    }
  },
  foreground(c,Y,light,f){dew(c,Y,light,f.attempt);}
};
