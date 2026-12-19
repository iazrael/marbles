import {feedTrack} from './match-h.js';
import { RAMP } from './contract.js';
import { CREEK_MOUTH, CREEK_TO_LOTUS, ROOT_RETURN, flowerSide } from './flower-route.js';

const palette={
  left:{outer:'#352c1c',rim:'#77563b',bed:'#3c3b29',edge:'#bdb175',leaf:'#769c59'},
  right:{outer:'#24433a',rim:'#66826f',bed:'#48685e',edge:'#c0e0b7',leaf:'#92b771'},
};
export async function loadFlowerGrain(){
  const images=await Promise.all(['root','creek'].map(async kind=>{
    const img=new Image();
    img.src=new URL('../assets/flower-'+kind+'-grain.webp',import.meta.url).href;
    try{await img.decode();return img;}catch{return null;}
  }));
  return images;
}
function channel(c,Y,full,tint,f,progress,grain){
  const nodes=full.slice(0,Math.max(2,Math.ceil(progress*full.length)));
  c.beginPath();
  c.moveTo(nodes[0].x,Y(nodes[0].y));
  for(const n of nodes.slice(1))c.lineTo(n.x,Y(n.y));
  c.shadowColor='#141f18a6';c.shadowBlur=9;c.shadowOffsetY=5;
  c.lineWidth=68;c.strokeStyle=tint.outer;c.stroke();
  c.shadowBlur=c.shadowOffsetY=0;
  for(const [width,shade] of [[57,tint.rim],[44,tint.bed]]){
    c.lineWidth=width;c.strokeStyle=shade;c.stroke();
  }
  if(grain){
    c.strokeStyle=c.createPattern(grain,'repeat')??tint.bed;
    c.lineWidth=43;c.globalAlpha=grain.naturalWidth<100?.29:.59;c.stroke();
  }
  // Small broken highlights follow irregular edges, not painted lane markings.
  for(let i=5;i<nodes.length-4;i+=5){
    const a=nodes[i],b=nodes[i+1],dx=b.x-a.x,dy=Y(b.y)-Y(a.y),d=Math.hypot(dx,dy);
    const t=i%2?1:-1, offset=22+4*Math.sin(i);
    const x=a.x+t*offset*dy/d,y=Y(a.y)-t*offset*dx/d;
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(x+dx/d*9+dy/d*2,y+dy/d*9-dx/d*2,x+dx/d*17,y+dy/d*17);
    c.lineWidth=2;c.strokeStyle=tint.edge;c.globalAlpha=i%2?.27:.58;c.stroke();
  }
  c.globalAlpha=1;
  // Snug inside the channel, small wet glints show the direction of travel.
  if(f.reducedMotion)return;
  for(let j=0;j<5;j++){
    const idx=Math.min(nodes.length-1,Math.floor(((f.time*.79+j/5)%1)*nodes.length));
    const n=nodes[idx];
    c.beginPath();c.arc(n.x,Y(n.y),3.3,0,Math.PI*2);
    c.fillStyle=tint.edge;c.globalAlpha=.59;c.fill();
  }
  c.globalAlpha=1;
}
function leafyMouth(c,Y,gate,tint,open,f){
  const x=gate.x,y=Y(gate.y);
  c.save();c.translate(x,y);c.rotate(-.55+.12*open);
  const breath=f.reducedMotion?0:Math.sin(f.time*3)*2;
  c.beginPath();c.ellipse(0,0,(gate===RAMP?60:48)+breath,28,0,0,Math.PI*2);
  c.fillStyle=open?tint.outer:'#253825';c.fill();
  c.lineWidth=3;c.strokeStyle=tint.rim;c.stroke();
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.translate(3+25*open,0);
    c.beginPath();c.moveTo(-7,13);
    c.bezierCurveTo(10,-27,35,-23,41,-19);
    c.bezierCurveTo(27,5,18,22,-7,13);
    const paint=c.createLinearGradient(3,-17,26,15);
    paint.addColorStop(0,tint.edge);paint.addColorStop(.34,tint.leaf);paint.addColorStop(1,'#385338');
    c.fillStyle=paint;c.fill();
    c.beginPath();c.moveTo(0,10);c.quadraticCurveTo(22,-2,35,-15);
    c.strokeStyle=tint.edge;c.lineWidth=2.2;c.stroke();
    c.restore();
  }
  c.restore();
}
// Short silhouettes stay outside the collision silhouette; wood hooks toward the
// return bat, water opens toward the creek. A spent root retains just its dry scar.
function matchBudMarks(c,Y,f){
  if(!f.matchH||f.pillars?.motion)return;
  for(const p of f.pillars?.posts??[]){
    if(p.i===1)continue;
    c.save();c.translate(p.x,Y(p.y));c.lineCap='round';c.lineJoin='round';
    if(p.i===0){
      c.beginPath();c.moveTo(-25,32);c.bezierCurveTo(-40,44,-49,49,-57,49);
      if(!f.rootUsed)c.bezierCurveTo(-70,58,-65,68,-79,71);
      c.strokeStyle='#423221';c.lineWidth=10;c.stroke();c.strokeStyle=f.rootUsed?'#93816b':'#c09b67';c.lineWidth=4;c.stroke();
      if(!f.rootUsed){for(const [x,y] of [[-56,49],[-65,57]]){c.beginPath();c.moveTo(x,y+2);c.quadraticCurveTo(x-17,y+3,x-19,y-8);c.quadraticCurveTo(x-5,y-9,x,y+2);c.fillStyle='#b2c57d';c.fill();}}
    }else{
      const pulse=f.reducedMotion?0:(1+Math.sin(f.time*3))*.5;
      for(let j=0;j<2;j++){const d=j*10;c.beginPath();c.moveTo(32+d,30+d);c.quadraticCurveTo(53+d,30+d,58+d,13+d);
        c.strokeStyle=j?'#8bb9ac':'#c8e7d3';c.lineWidth=4-j;c.globalAlpha=.67+.21*pulse;c.stroke();}
    }
    c.restore();
  }
}
export function drawFlowerRoute(c,Y,f,age,grain){
  const t=f.reducedMotion?1:Math.min(1,Math.max(.001,age/.28));
  const progress=1-(1-t)**3;
  if(!f.flowerRoutes)return;
  c.save();
  if(f.matchH&&f.ball.mode==='launch'){// The ball stays inside a visible root while being dealt to the left bat.
    channel(c,Y,feedTrack.nodes,palette.left,f,1,grain?.[0]);
  }
  if(f.route==='left'&&(!f.matchH||f.ball.mode==='branch'))channel(c,Y,(f.rootTrack??ROOT_RETURN).nodes,palette.left,f,progress,grain?.[0]);
  if(f.route==='right')channel(c,Y,CREEK_TO_LOTUS.nodes,palette.right,f,progress,grain?.[1]);
  // Keep the pre-existing upper ramp readable when it isn't redirected.
  if(!f.matchH&&f.route==='left')leafyMouth(c,Y,RAMP,palette.left,progress,f);
  if(f.route!=='left')leafyMouth(c,Y,CREEK_MOUTH,palette.right,f.route==='right'?progress:0,f);
  matchBudMarks(c,Y,f);
  if(!f.matchH&&!f.route&&!f.pillars?.motion){
    const posts=f.pillars?.posts;
    for(const p of posts??[]){
      const side=flowerSide(posts,p.i);
      if(!side)continue;
      c.beginPath();c.ellipse(p.x,Y(p.y+9),p.r+16,p.r*.46,0,0,Math.PI*2);
      c.strokeStyle=palette[side].edge;c.lineWidth=3.5;c.globalAlpha=.67;c.stroke();
    }
  }
  c.restore();
}
