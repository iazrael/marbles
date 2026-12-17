// A recessed glass bed, a hinged copper flap, and two ferrules. Only the
// first bloom opens it: leave a dim impression after the ball has rolled out.
import { returnPath, returnTime } from './tracks.js';

const clamp=n=>Math.max(0,Math.min(1,n));
function finish(g,colours){
  colours.forEach((s,i)=>g.addColorStop(i/(colours.length-1),s));
  return g;
}
const brass=['#402611','#b97636','#ffdc90','#865125','#503019','#e0ad65','#57391d'];
const jade=['#112822','#235144','#7e9566','#214439','#0c261f'];

function lid(c,opening){
  // The hinge is pinned to the near lip. Turn past edge-on so the rear face
  // (oxidized green) can be distinguished from the polished leaf escutcheon.
  const angle=opening*2.28, face=Math.cos(angle);
  c.translate(0,-34);
  c.save();
  c.transform(1,0,-.17*Math.sin(angle),face,0,0);
  function plate(inset,paint,stroke){
    const w=49-inset;
    c.beginPath();c.moveTo(-w,2+inset);c.lineTo(w,2+inset);
    c.lineTo(w,52-inset);
    c.quadraticCurveTo(w-4,66-inset,0,71-inset);
    c.quadraticCurveTo(-w+4,66-inset,-w,52-inset);
    c.closePath();c.fillStyle=paint;c.fill();c.strokeStyle=stroke;c.lineWidth=2;c.stroke();
  }
  const rim=finish(c.createLinearGradient(-50,0,50,8),brass);
  plate(0,rim,'#241b11');
  plate(6,finish(c.createLinearGradient(0,0,0,68),face>0?brass:jade),'#ffdb91');
  c.beginPath();c.moveTo(-27,37);
  c.quadraticCurveTo(1,6,27,33);c.quadraticCurveTo(-1,62,-27,37);
  c.fillStyle=face>0?'#1b3d32':rim;c.fill();
  c.strokeStyle='#f7cc84';c.stroke();
  c.beginPath();c.moveTo(-29,37);c.lineTo(21,33);
  c.strokeStyle=face>0?'#f7cc84':'#3c2417';c.stroke();
  c.restore();
  c.fillStyle='#201912';c.fillRect(-53,-7,106,14);
  c.fillStyle=finish(c.createLinearGradient(0,-6,0,7),brass);
  for(const x of [-51,-16,19])c.fillRect(x,-6,32,12);
}

// Bake a wet, interrupted root bank once per projection, never in the draw
// loop. Distances are measured along the real, projected return route.
export function bakeRunnel(Y,atlas){
  const sheet=document.createElement('canvas'),x=162,y=Math.floor(Y(680))-48;
  sheet.width=420;sheet.height=Math.ceil(Y(880))-y+54;
  const c=sheet.getContext('2d');
  c.translate(-x,-y);
  const nodes=returnPath.nodes.map(p=>[p.x,Y(p.y)]);
  const normals=nodes.map((p,i)=>{
    const a=nodes[i-1]||p,b=nodes[i+1]||p;
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    return [-dy/d,dx/d];
  });
  // Taper both ends of each brush mark. The underlying stone supplies grain.
  function wash(a,b,offset,radius,tint){
    c.beginPath();
    for(const side of [1,-1])for(let j=0;j<=b-a;j++){
      const i=side===1?a+j:b-j, t=(i-a)/(b-a);
      const [px,py]=nodes[i],[nx,ny]=normals[i];
      const d=offset+side*radius*Math.sin(Math.PI*t)**.56*(1+.14*Math.sin(i*1.35+radius))+
        2.6*Math.sin(.61*i+offset)+1.3*Math.cos(1.74*i);
      c.lineTo(px+nx*d,py+ny*d);
    }
    c.closePath();c.fillStyle=tint;c.fill();
  }
  wash(4,60,0,32,'#0313113b');
  wash(4,59,1,27,'#536d654f');
  wash(8,55,3,13,'#8db8ad42');
  // The lower-left cell of the 2×2 launch atlas is the actual pond.
  // Mirror its wet pebbles inside the wash, without adding a new download.
  c.save();c.globalCompositeOperation='source-atop';c.globalAlpha=.68;
  const cell=atlas.width/2;
  for(let row=0;row*84<sheet.height;row++)for(let col=0;col*96<sheet.width;col++){
    const sx=col%2?-1:1,sy=row%2?-1:1;
    c.setTransform(sx,0,0,sy,(col+col%2)*96,(row+row%2)*84);
    c.drawImage(atlas,.29*cell,1.42*cell,.45*cell,.32*cell,0,0,96,84);
  }
  c.restore();
  for(const [a,b,d] of [[9,27,-25],[20,34,-31],[29,45,-22],[39,53,-18]]){
    wash(a,b,d,9,'#0a130f80');
    wash(a,b,d+1,6,'#61472d9a');
    wash(a,b-3,d+4,2,'#c2a87c96');
    wash(a+2,b-4,d-5,4,'#647232a6');
    wash(a+2,b-7,d-3,1.6,'#c3bd79a6');
  }
  // Broken reflections, not a continuous line or an aim guide.
  for(let i=8;i<51;i+=3){
    const d=15*Math.sin(i*1.32);
    wash(i,i+5,d,1.5,'#93c7b683');
    wash(i+1,i+3,d+2,1.2,'#eefed8a3');
  }
  return {sheet,x,y};
}

export function returnRail(c,Y,light,f,exitAge,runnel=null){
  if(!f.blooms||f.drill)return;
  const moving=f.ball.mode==='return';
  const t=moving?f.ball.progress*returnTime:returnTime;
  const early=f.reducedMotion?1:clamp(t/.08);
  const active=moving?1:f.reducedMotion?0:clamp(1-exitAge/.4);
  const nodes=returnPath.nodes;
  function align(i){
    const p=nodes[i],a=nodes[i-1],b=nodes[i+1];
    c.translate(p.x,Y(p.y));
    c.rotate(Math.atan2(Y(b.y)-Y(a.y),b.x-a.x));
  }
  c.save();
  c.globalAlpha=early*(.28+.72*active);
  if(runnel){
    c.globalAlpha*=active*(f.reducedMotion?1:clamp((t-.11)/.13));
    if(active)c.drawImage(runnel.sheet,runnel.x,runnel.y);
    c.restore();
    return;
  }
  if(active){
    c.save();c.lineCap='butt';
    c.beginPath();c.moveTo(nodes[0].x,Y(nodes[0].y));
    for(const p of nodes)c.lineTo(p.x,Y(p.y));
    const edge=finish(c.createLinearGradient(230,Y(850),486,Y(730)),brass);
    const bed=finish(c.createLinearGradient(245,Y(795),310,Y(870)),
      ['#091b19','#1a382c','#785528','#3d2b16','#1c322b','#0b201f']);
    c.globalAlpha*=active*(f.reducedMotion?1:clamp((t-.11)/.13));
    for(const [w,paint] of [[82,'#0a1513'],[77,edge],[67,'#482c16'],[63,'#f2c17b'],[59,'#0a1716'],[51,bed]]){
      c.strokeStyle=paint;c.lineWidth=w;c.stroke();
    }
    // A narrow, broken reflection tracks the skylight on curved glass.
    const glass=finish(c.createLinearGradient(225,Y(852),465,Y(733)),
      ['#fff5cf00','#ffe7ad38','#ffda8400','#b6ebed36','#fff5cf00']);
    c.strokeStyle=glass;c.lineWidth=39;c.stroke();
    c.strokeStyle=bed;c.lineWidth=33;c.stroke();
    // Turned bronze fittings clamp the glass to the playing surface.
    for(const i of [26,57]){
      c.save();align(i);
      c.fillStyle=finish(c.createLinearGradient(-9,0,9,0),brass);
      c.fillRect(-9,-43,18,86);
      for(const y of [-34,34]){
        c.beginPath();c.arc(0,y,4,0,Math.PI*2);
        c.fillStyle='#543115';c.fill();c.strokeStyle='#ffdf9e';c.lineWidth=1.8;c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  c.save();align(17);
  // A short mounting tongue meets the iris even after the channel dims.
  c.beginPath();c.moveTo(-42,-40);c.quadraticCurveTo(-78,-42,-96,-18);
  c.lineTo(-105,-9);c.quadraticCurveTo(-72,-29,-42,-27);c.closePath();
  c.fillStyle='#172824';c.fill();c.strokeStyle='#d8a965';c.lineWidth=2.5;c.stroke();
  const u=f.reducedMotion?1:clamp((t-.045)/.3);
  lid(c,u*u*(3-2*u));c.restore();
  if(!f.reducedMotion&&moving){
    c.globalCompositeOperation='lighter';
    light('#ffb343',f.ball.x,Y(f.ball.y),94,87,.58);
  }
  c.restore();
}
