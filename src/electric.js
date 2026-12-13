import { SOCKETS } from './contract.js';

// Two layers of the same effect: a fine filament and a cool halo. Geometry
// remains stable during each pulse, so the light moves instead of the stroke.
export const coilWidth=304;
const pin=(x,y)=>[x/370,y/456];
export const coilPins={
  crown:pin(212,24),
  upper:pin(238,118),
  lower:pin(236,173),
  lowerLeft:pin(163,210),
  upperLeft:pin(159,141)
};
export function coilPin(name,width,height){
  const [u,v]=coilPins[name];
  return [width*(u-.5)-10,height*(v-.96)+SOCKETS.coil.r];
}
export function boltTrace(start,end,bends){
  const dx=end[0]-start[0],dy=end[1]-start[1],d=Math.hypot(dx,dy)||1;
  return [start,...bends.map(([u,b])=>[start[0]+dx*u-dy/d*b,start[1]+dy*u+dx/d*b]),end];
}
export function revealTrace(points,amount){
  if(amount>=1)return points;
  const result=[points[0]];
  let left=Math.max(0,amount)*points.slice(1).reduce((total,p,i)=>total+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
  for(let i=1;i<points.length&&left>0;i++){
    const [x,y]=points[i-1], [a,b]=points[i], segment=Math.hypot(a-x,b-y);
    if(left>=segment){result.push(points[i]);left-=segment;}
    else {result.push([x+(a-x)*left/segment,y+(b-y)*left/segment]);break;}
  }
  return result;
}
export function filament(c,points,width,alpha){
  if(points.length<2||alpha<=0)return;
  c.save();
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  for(const [stroke,scale,a] of [['#33bfff',4.6,.17],['#89ebff',1.75,.52],['#effeff',.64,.95]]){
    c.lineWidth=width*scale;c.globalAlpha=alpha*a;c.strokeStyle=stroke;c.stroke();
  }
  c.restore();
}
const idleArcs=[
  ['upper','lower',[[.26,-11],[.43,-18],[.56,-13],[.79,-12]]],
  ['upperLeft','lowerLeft',[[.23,10],[.41,18],[.56,12],[.74,10]]],
  ['crown','upper',[[.18,-16],[.39,-34],[.60,-30],[.77,-24],[.86,-13]]]
];
export function coilCorona(c,light,width,height,time,charged){
  const rate=charged?.48:1.54;
  const count=Math.floor(time/rate),u=time/rate-count;
  // Between pulses, allow the real copper and glass to read on small screens.
  if(u>=.43)return;
  const a=Math.sin(Math.PI*u/.43)**1.25, route=idleArcs[count%(charged?3:2)];
  const [from,to,bends]=route,start=coilPin(from,width,height),end=coilPin(to,width,height);
  filament(c,boltTrace(start,end,bends),charged?2.3:1.55,a*(charged?.94:.55));
  light('#76ddff',...start,12,10,a*.74);
  light('#76ddff',...end,16,12,a*.51);
}
