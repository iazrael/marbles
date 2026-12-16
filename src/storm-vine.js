import { filament } from './electric.js';

// Normalized artwork anchors. The root stays on the unchanged collision
// centre; tucking the canopy after a rack shift only shortens the texture.
const root=[.336,.826], drop=[.906,.245];
const branch=[drop,[.916,.207],[.936,.164],[.916,.121],[.883,.089],
  [.831,.093],[.779,.116],[.718,.167],[.668,.23],[.641,.278],[.651,.337]];
export function stormVineLayout(retract=0){
  const w=205,h=205-Math.min(49,retract*.47);
  const pin=([u,v])=>[(u-root[0])*w-14,(v-root[1])*h+24];
  return {w,h,left:pin([0,0])[0],top:pin([0,0])[1],drop:pin(drop),points:branch.map(pin)};
}
export function stormVine(c,light,image,{retract,charged,seed,age,reduced}){
  const {w,h,left,top,drop:d,points}=stormVineLayout(retract);
  light('#061612',-7,23,104,54,.78);
  c.drawImage(image,left,top,w,h);
  const discharge=age>=0&&age<.24;
  if(charged||seed||discharge){
    c.save();
    c.globalCompositeOperation='lighter';
    light(charged||discharge?'#85e6fa':'#b2ddff',...d,charged?33:14,charged?30:15,discharge?.94:charged?.86:.62);
    c.translate(...d);
    c.beginPath();c.ellipse(0,0,charged?6.5:2.9,charged?8.5:3.7,-.22,0,Math.PI*2);
    c.fillStyle=charged||discharge?'#effffc':'#bce8f7';c.fill();
    c.restore();
  }
  if(discharge&&!reduced){
    const u=age/.24, first=Math.floor(u*3), end=Math.min(points.length, first+3+Math.floor(u*15));
    filament(c,points.slice(first,end),1.9,Math.sin(Math.PI*Math.min(1,.17+u*.83))*1.25);
  }
}
