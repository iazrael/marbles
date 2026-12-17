// Cosmetic only. One tiny raster atlas; no extra startup dependency.
// Positions use the same world projection and ball aperture as the garden.
import { HEART, R, W } from './contract.js';

const atlas=new URL('../assets/two-leaves.webp',import.meta.url).href;
const shoreY=752, settle=.44, duration=.67;
const clamp=(x)=>Math.min(1,Math.max(0,x));

export function createTwoLeafArt(field,Y){
  const doc=field.ownerDocument;
  const layer=doc.createElement('div');
  layer.className='garden two-leaf-garden';
  layer.ariaHidden='true';
  layer.hidden=true;
  field.after(layer);
  function part(name){
    const el=doc.createElement('div');
    el.className=name;
    el.hidden=true;
    el.style.backgroundSize='500% 100%';
    el.style.filter='drop-shadow(0 2px 1px #07271bc4)';
    layer.append(el);
    return {el};
  }
  const ramp=part('two-leaf-roll'),cross=part('two-leaf-tip'),dew=part('two-leaf-dew');
  const drops=Array.from({length:5},()=>part('two-leaf-drop'));
  let request=null,opened=[null,null];

  function hide(p){if(!p.el.hidden)p.el.hidden=true;}
  function drawPart(p,frame,x,y,size,opacity,height,ball){
    const {el}=p;
    if(el.hidden)el.hidden=false;
    const set=(key,value)=>{
      if(p[key]!==value){p[key]=value;el.style[key]=value;}
    };
    set('backgroundImage','url("'+atlas+'")');
    set('backgroundPosition',frame*25+'% 0%');
    set('left',100*x/W+'%');
    set('top',100*Y(y)/height+'%');
    set('width',100*size/W+'%');
    set('opacity',String(Math.round(opacity*100)/100));
    const dx=ball?.x-x,dy=Y(ball?.y)-Y(y);
    const mask=Math.abs(dx)<size/2+R&&Math.abs(dy)<size/2+R
      ?'radial-gradient(circle at '+(50+100*dx/size)+'% '+(50+100*dy/size)+'%,transparent '+(100*(R+1)/size)+'%,#000 '+(100*(R+3)/size)+'%)':'';
    set('maskImage',mask);
    set('webkitMaskImage',mask);
  }

  function reset(){
    layer.hidden=true;
    opened=[null,null];
    for(const p of [ramp,cross,dew,...drops])hide(p);
  }

  function draw(f,height){
    const s=f.twoLeaf;
    if(!s?.visible||f.drill){reset();return;}
    if(!request){request=new Image();request.fetchPriority='low';request.src=atlas;}
    if(layer.hidden)layer.hidden=false;
    const {time=0,reducedMotion,ball}=f;
    const show=(p,i,earned,x)=>{
      if(!earned)opened[i]=null;
      else if(opened[i]===null)opened[i]=time;
      if(f.heartOpen>0&&!earned){hide(p);return;}
      const grow=earned&&!reducedMotion?clamp((time-opened[i])/settle):1;
      drawPart(p,i*2+(earned?1:0),x,shoreY,earned?81+grow*17:86,earned?1:.69,height,ball);
    };
    show(ramp,0,s.ramp,HEART.x-94);
    show(cross,1,s.cross,HEART.x+94);
    if(s.dew&&!(f.heartOpen>0))drawPart(dew,4,HEART.x,shoreY+38,43,.96,height,ball);
    else hide(dew);
    const splash=s.splash;
    if(splash==null||splash<0||splash>=duration){drops.forEach(hide);return;}
    const u=clamp(splash/duration);
    drops.forEach((p,i)=>{
      const d=i-2, t=reducedMotion?.6:u;
      const x=HEART.x+d*(13+40*t);
      const y=HEART.y+52-96*t+162*t*t+Math.abs(d)*6;
      drawPart(p,4,x,y,20+3*(i%2),(1-u)*.92,height,ball);
    });
  }

  return {draw,reset};
}
