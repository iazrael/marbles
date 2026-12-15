// Presentation only: every cue is anchored to the playfield, never the camera.
import { BUMPERS, HEART, RAMP, SOCKETS } from './contract.js';
import { boltTrace, revealTrace, filament } from './electric.js';

const TAU=2*Math.PI;
const clamp=u=>Math.max(0,Math.min(1,u));
const ease=u=>1-(1-clamp(u))**3;
const envelope=u=>Math.sin(Math.PI*clamp(u));
const gold='#ffba52', ice='#74eaff', pearl='#fff1c6';
const duration={launch:.36,bumper:.38,flipper:.22,ramp:1.09,discharge:.62,bloom:1.65,open:.42,pull:.46,magnet:.32,vine:.6,seed:.32};
const MAX_CUES=24;
const fade=(age,start,end)=>clamp((end-age)/(end-start));

export function createKinetics(c,Y,light,ramp,terminal){
  const cues=[];
  let sequence=0;
  const project=([x,y])=>[x,Y(y)];
  function line(points,col,w,alpha){
    if(points.length<2||alpha<=0)return;
    c.globalAlpha=clamp(alpha);
    c.beginPath();c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function ray(points,tint,alpha,width=3){
    line(points,tint,width*3.8,alpha*.23);
    line(points,tint,width*1.7,alpha*.67);
    line(points,'#ffffee',width*.62,alpha*.93);
    c.globalAlpha=1;
  }
  function ring(x,y,r,flat,a,s,col,w,alpha){
    if(alpha<=0)return;
    c.globalAlpha=clamp(alpha);c.beginPath();
    c.ellipse(x,y,r,r*flat,0,a,a+s);
    c.strokeStyle=col;c.lineWidth=w;c.stroke();c.globalAlpha=1;
  }
  function add(event,t){
    const {type,x,y}=event;
    if(!Object.hasOwn(duration,type)||!Number.isFinite(x+y))return;
    if(cues.length>=MAX_CUES){
      // Preserve the last big beat when the ball rattles quickly.
      const small=cues.findIndex(q=>q.type!=='bloom');
      if(small<0&&type!=='bloom')return;
      cues.splice(Math.max(0,small),1);
    }
    cues.push({...event,t,seed:++sequence});
  }
  function ignition(q,age){
    // A quick spring recoil and rising sparks give the first tap a payoff.
    const u=age/.36, a=1-u, y=Y(q.y);
    light(gold,q.x,y+24,61,81,a*.75);
    ring(q.x,y+16,10+35*ease(u),.41,0,TAU,pearl,2.7,a*.92);
    for(let i=0;i<6;i++){
      const x=q.x+(i-2.5)*(5+ease(u)*6), py=y+10-(124+i%3*46)*u;
      ray([[x,py+10+u*22],[x,py]],gold,a*.54,1.9);
    }
  }
  function impact(q,age){
    const p=q.post??BUMPERS[q.i], bumper=q.type==='bumper'&&p;
    const strength=clamp(q.strength??.65);
    const angle=bumper?Math.atan2(q.y-p.y,q.x-p.x):q.i===1?-2.3:-.85;
    const u=age/duration[q.type], y=Y(q.y);
    light(gold,q.x,y,58+32*strength,49,(1-u)*(.37+.36*strength));
    for(let i=0;i<(bumper?8:5);i++){
      const a=angle+(i%2?-1:1)*(.16+i*.133);
      const d=(27+strength*59+i*7)*ease(u);
      const x1=q.x+Math.cos(a)*d, y1=y+Math.sin(a)*d+21*u*u;
      const len=(12+i%3*7)*Math.sin(Math.PI*clamp(u*1.2)) + 4;
      line([[x1-Math.cos(a)*len,y1-Math.sin(a)*len],[x1,y1]],i%3?gold:pearl,2+i%3,.85*(1-u));
    }
    if(bumper){
      const span=.65+u*1.6;
      ring(p.x,Y(p.y),p.r+9+44*ease(u),.79,angle-span/2,span,gold,4.4*(1-u)+.8,.82*(1-u));
    }
    c.globalAlpha=1;
  }
  function charge(age){
    // A moving head travels along the hand-registered lamp path, not a whole
    // ramp flashing at once. A fine copper afterglow decays behind the head.
    const head=clamp(age/.73)*(ramp.length-1);
    for(let i=0;i<ramp.length;i++){
      const distance=head-i;
      const power=(distance<0?clamp(1+distance):clamp(1-distance/3.45))*fade(age,.76,1.09);
      if(power<=0)continue;
      const [x,y]=project(ramp[i]);
      light(ice,x,y,50,42,power*.77);
      if(i>0 && distance>=0){
        ray([project(ramp[i-1]),[x,y]],ice,power,4.3);
        ring(x,y,8+12*(1-power),.8,0,TAU,pearl,1.6,power*.55);
      }
    }
  }
  function arc(q,source,p,age,n){
    const t=age-.065*n;
    if(t<=0||t>=.40)return;
    const dest=project([p.x,p.y]);
    const dx=dest[0]-source[0],dy=dest[1]-source[1],distance=Math.hypot(dx,dy);
    const scale=Math.min(1,distance/255), handed=(q.seed+n)%2?1:-1;
    const shape=[[.19,-16],[.35,10],[.44,-12],[.64,-1],[.83,14]];
    const spine=boltTrace(source,dest,shape.map(([u,b])=>[u,b*scale*handed]));
    const v=ease(t/.13), opacity=fade(t,.088,.38);
    filament(c,revealTrace(spine,v),n===0?4.6:3.6,opacity);
    if(n===0&&v>.67&&distance>110){
      // A single fork shares a vertex and tapers away from the bright spine.
      const root=spine[4], end=[root[0]+dx*.19-dy*.085*handed,root[1]+dy*.19+dx*.085*handed];
      const fork=boltTrace(root,end,[[.43,-4*handed],[.69,3*handed]]);
      filament(c,revealTrace(fork,(v-.67)/.33),1.45,opacity*.62);
    }
    if(t>.10){
      const [x,y]=dest,u=clamp((t-.10)/.28);
      light(ice,x,y,87,70,(1-u)*.55);
      ring(x,y,p.r+35*ease(u),.82,0,TAU,ice,2.1,(1-u)*.58);
    }
  }
  // Progressive traces follow the inlaid metal, not a predicted ball path.
  function conduit(a,b,bend,progress,tint,opacity){
    const path=[];
    for(let i=0;i<=10;i++){
      const u=clamp(progress-.32+i*.032);
      path.push([a.x+(b.x-a.x)*u,Y(a.y+(b.y-a.y)*u+4*bend*u*(1-u))]);
    }
    ray(path,tint,opacity,3.5);
    light(tint,...path.at(-1),32,29,opacity*.76);
  }
  function awaken(age,lamps){
    for(const [n,p] of lamps.entries()){
      const i=p.i??n;
      const u=(age-.027*i)/.285;
      if(u>0&&u<1.25)conduit(p,HEART,38-35*i,u,gold,.84*envelope(u/1.25));
    }
  }
  function lift(q,age){
    const {x,y}=SOCKETS.vine;
    const u=age/.6, spread=clamp(1-u*u);
    const bend=25*Math.sin(Math.PI*clamp(u*6))-61*envelope((u-.13)*1.7);
    const midY=Y(y)+bend;
    c.save();c.globalAlpha=1-u;c.beginPath();
    c.moveTo(x-109*spread,Y(y));
    c.quadraticCurveTo(q.x,midY+1.3*bend,x+109*spread,Y(y));
    c.strokeStyle='#83ce5f';c.lineWidth=7*spread+1;c.stroke();
    c.strokeStyle='#fff5b2';c.lineWidth=2.2;c.stroke();
    light('#aee95c',q.x,midY,83,45,.67);
    for(const sign of [-1,1]){
      c.save();c.translate(x+sign*74*spread,midY-bend*.47);c.rotate(-sign*(.6+u*1.6));
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(6,-26,35,-19);
      c.quadraticCurveTo(28,9,0,0);c.fillStyle='#9aca57';c.fill();c.restore();
    }
    c.restore();
  }
  function blossom(age,heart,lamps){
    for(const [n,p] of lamps.entries()){
      const {x,y:wy,r,i=n}=p,y=Y(wy);
      const t=age-.13-i*.075;
      if(t<0)continue;
      const open=ease(t/.43), a=fade(t,.32,1.26);
      light(gold,x,y,138,114,a*.56*open);
      for(let j=0;j<5;j++){
        // Petal-shaped reflections unfold around each flower lamp.
        c.save();c.globalAlpha=a*open*.56;c.translate(x,y);
        c.scale(1,.79);c.rotate(j*TAU/5-.3+open*.25);
        c.beginPath();c.moveTo(r*.53,0);
        c.quadraticCurveTo(r*(1+open*.33),-r*.48*open,r*(1.12+open*.43),0);
        c.quadraticCurveTo(r*(1+open*.33),r*.48*open,r*.53,0);
        c.strokeStyle=pearl;c.lineWidth=2.8;c.stroke();c.restore();
        const theta=j*TAU/5-.3+open*.25;
        const dist=r*(1.45+open*.9)+t*26;
        const sx=x+Math.cos(theta)*dist,sy=y+Math.sin(theta)*dist*.8;
        light(pearl,sx,sy,14,12,a*.7*open);
        line([[sx-3,sy],[sx+3,sy]],pearl,2,a*open);
      }
      c.globalAlpha=1;
    }
    const u=(age-.38)/1.21, v=ease(u), alpha=envelope(u)*.54;
    const x=heart?HEART.x:543,y=Y(heart?HEART.y:515);
    if(alpha>0){
      for(let i=0;i<8;i++){
        const start=i*TAU/8+v*.35;
        ring(x,y,115+470*v,.83,start,.29+v*.35,pearl,3,alpha);
        ring(x,y,97+430*v,.83,start+.18,.19,gold,7,alpha*.46);
      }
      light('#ffc56d',x,y,272,198,alpha*.54);
    }
  }
  function draw(time,reduced,lamps=BUMPERS){
    for(let i=cues.length-1;i>=0;i--){
      if(time-cues[i].t>=duration[cues[i].type]||reduced)cues.splice(i,1);
    }
    if(!cues.length)return;
    c.save();c.globalCompositeOperation='lighter';
    for(const q of cues){
      const age=time-q.t;
      if(age<0)continue;
      if(q.type==='launch')ignition(q,age);
      else if(q.type==='bumper'||q.type==='flipper')impact(q,age);
      else if(q.type==='ramp')charge(age);
      else if(q.type==='seed'){
        const p=project([q.x,q.y]),u=age/.32;
        if(q.source==='coil'&&terminal){
          const spine=boltTrace(terminal(),p,[[.18,-11],[.34,12],[.51,-7],[.78,9]]);
          filament(c,revealTrace(spine,ease(u*4)),4.7,fade(u,.24,1));
        }
        const tint=q.source==='coil'?ice:'#bdf277';
        light(tint,...p,78,68,.62*(1-u));
        ring(...p,27+53*ease(u),.85,0,TAU,tint,4*(1-u)+1,.74*(1-u));
      }
      else if(q.type==='discharge'){
        // Source halo still appears on a spent target with no new lamps.
        const source=q.source==='coil'&&terminal?terminal():project([q.x,q.y]);
        light(ice,...source,66,57,.52*fade(age,.04,.32));
        lamps.filter((p,i)=>(q.lamps??0)&(1<<(p.i??i)))
          .sort((a,b)=>Math.hypot(a.x-q.x,a.y-q.y)-Math.hypot(b.x-q.x,b.y-q.y))
          .forEach((p,i)=>arc(q,source,p,age,lamps.length>3?i>>1:i));
      }else if(q.type==='bloom')blossom(age,q.heart,lamps);
      else if(q.type==='open')awaken(age,lamps);
      else if(q.type==='vine')lift(q,age);
      else if(q.type==='pull'){
        const u=age/.46;
        conduit(SOCKETS.magnet,RAMP,89,u*1.28,'#dfa5ff',.83*envelope(u));
      }else if(q.type==='magnet'){
        const u=age/.32,{x,y}=SOCKETS.magnet;
        for(let i=0;i<3;i++)ring(x,Y(y),39+71*(1-u),.8,i*TAU/3+u*1.8,1.26,'#efbbff',4,1-u);
      }
    }
    c.restore();
  }
  return {add,draw,reset:()=>{cues.length=0;sequence=0;}};
}
