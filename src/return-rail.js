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

export function returnRail(c,Y,light,f,exitAge){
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
