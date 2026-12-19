// Local-only match recorder. No network, device identifiers or raw key/touch data.
// The CLI uses this same recorder to check a replay against the exported evidence.
import { STEP } from './contract.js';

const round=n=>Math.round(n*100)/100;
function vector(x,y){
  return [round(x),round(y),x||y?round(Math.atan2(y,x)*180/Math.PI):null];
}

function ring(limit){
  const rows=[];
  let dropped=0;
  return {
    push(value){
      if(rows.length<limit)rows.push(value);
      else rows[dropped++%limit]=value;
    },
    get dropped(){return dropped;},
    read(){
      const at=dropped%limit;
      return rows.slice(at).concat(rows.slice(0,at));
    }
  };
}

export function createTrace(meta){
  // Preserve the independent input stream much longer than the derived hits.
  // Even when a hit ring wraps, the entire run can still be simulated.
  const commands=ring(4096), hits=ring(1024), events=ring(512);
  let t=-1,mask=0,power=0,launch=meta.practice?1:0,ball=1,score=0;
  const slowFrames=ring(80);
  let frameCount=0,over25=0,over50=0,maxGap=0,maxWork=0;
  let lastPosts=null,layout=-1,state;
  const touching=new Map();
  function action(op,...args){
    if(op==='launch'){launch++;ball=args[1];}
    commands.push([t+1,op,...args]);
  }
  function begin(input,solver){
    state=solver;
    t++;
    const pads=Number(input.left)+2*Number(input.right);
    // Includes ready-state pulls (the last one changes entryY), short latches,
    // both thumb modes, and presses spanning a launch. Never round input.
    if(pads!==mask||input.power!==power){
      mask=pads;power=input.power;
      commands.push([t,'input',mask,power]);
    }
  }
  function impact(sub,type,i,b,vx,vy,normalSpeed){
    if(t<0)return; // The practice solver re-creates its fixture before play.
    // Resting rubber/gravity can generate 360 tiny corrections/sec. Keep first
    // contact, every distinct impact, and all high-energy cooldown contacts.
    if(type==='wall'||type==='flipper'){
      const key=type+i, micro=t*3+sub, last=touching.get(key);
      touching.set(key,micro);
      if(normalSpeed<20&&micro-last<=1)return;
    }
    hits.push({t,sub,ball,launch,type,i,x:round(b.x),y:round(b.y),
      in:vector(vx,vy),out:vector(b.vx,b.vy)});
  }
  function rack(pillars){
    if(!pillars||lastPosts===pillars.posts)return;
    lastPosts=pillars.posts;layout=pillars.layout;
    events.push({t,ball,launch,type:'rack',layout,posts:lastPosts.map(p=>[p.i,p.x,p.y,p.r])});
  }
  function event(e,run,extras=[]){
    score=run?.score??0;
    // Side effects belong to the exact source contact. A charged remote
    // blossom is an extra, not another collision at the end of the frame.
    events.push({t,ball,launch,type:e.type,i:e.i,x:round(e.x),y:round(e.y),
      cradle:e.cradle,spent:e.spent,...(run?.matchH?{kind:e.kind,route:run.route,attempt:run.attack,rootUsed:run.rootUsed,precision:run.precise}:{}),position:e.position,layout,score,
      lit:run?.lit,blooms:run?.blooms,charged:run?.charged,seed:run?.seed,extras});
  }
  function frame(gap,solver,draw,steps,phase){
    if(!(gap>0))return;
    const work=solver+draw;
    frameCount++;
    if(gap>=25)over25++;
    if(gap>=50)over50++;
    maxGap=Math.max(maxGap,gap);maxWork=Math.max(maxWork,work);
    if(gap>=28||work>=12)slowFrames.push([t,round(gap),round(solver),round(draw),steps,phase]);
  }
  function snapshot(status){
    if(!launch)return null;
    const b=state?.ball;
    const end=b?{mode:b.mode,x:round(b.x),y:round(b.y),v:vector(b.vx,b.vy),angles:state.angles.map(round)}:null;
    return {...meta,status,end,ticks:t+1,ball,launch,score,
      dropped:{commands:commands.dropped,hits:hits.dropped,events:events.dropped},
      commands:commands.read(),hits:hits.read(),events:events.read(),
      ...(frameCount?{display:{frames:frameCount,over25,over50,maxGapMs:round(maxGap),maxWorkMs:round(maxWork),
        dropped:slowFrames.dropped,slow:slowFrames.read()}}:{})};
  }
  return {action,begin,impact,rack,event,frame,snapshot,get ticks(){return t+1;}};
}

const defaultPrefix='wild.pinball.log.v1.';
const limit=5, maxChars=320000;
const keep=rows=>rows.sort((a,b)=>b.id.localeCompare(a.id)).filter((row,i,all)=>
  !row.practice||!all.slice(0,i).some(previous=>previous.practice)).slice(0,limit);

// Read old sessions only on demand, never on the loading path. Keep the most
// recent practice alongside real matches, so retries can't evict a full run.
export function createJournal(getStorage=()=>localStorage,prefix=defaultPrefix){
  const memory=new Map();
  function keys(store){
    const list=[];
    for(let n=0;n<store.length;n++){
      const key=store.key(n);
      if(key?.startsWith(prefix))list.push(key.slice(prefix.length));
    }
    return list;
  }
  function save(trace,status){
    const run=trace?.snapshot(status);
    if(!run)return;
    memory.set(run.id,run);
    const recent=keep([...memory.values()]);
    for(const [key,row] of memory)if(!recent.includes(row))memory.delete(key);
    try{
      const store=getStorage();
      const ids=keys(store).filter(id=>id!==run.id);
      // The id suffix is a local sort discriminator, not a user identifier.
      const rows=keep([run,...ids.map(id=>({id,practice:id.endsWith('-p')}))]);
      for(const id of ids)if(!rows.some(row=>row.id===id))store.removeItem(prefix+id);
      if(!rows.includes(run))return;
      // No read/parse of old matches during a checkpoint. In an unusually
      // dense game, keep the input stream and trim only old derived evidence.
      let data=JSON.stringify(run);
      while(data.length>maxChars&&(run.hits.length||run.events.length)){
        for(const name of ['hits','events']){
          const n=Math.ceil(run[name].length/2);
          run[name].splice(0,n);run.dropped[name]+=n;
        }
        data=JSON.stringify(run);
      }
      if(data.length<=maxChars)store.setItem(prefix+run.id,data);
    }catch{/* Quota, disabled storage or privacy mode: retain this tab's runs. */}
  }
  function exportLog(){
    const rows=new Map(memory);
    try{
      const store=getStorage();
      for(const id of keys(store)){
        if(rows.has(id))continue;
        try{
          const raw=store.getItem(prefix+id);
          if(!raw||raw.length>maxChars)continue;
          const row=JSON.parse(raw);
          if(row?.id===id&&Array.isArray(row.commands)&&Array.isArray(row.events)&&Array.isArray(row.hits))
            rows.set(id,row);
        }catch{/* Ignore a corrupt session, not the other matches. */}
      }
    }catch{/* No persistent storage. */}
    return {schema:1,hz:1/STEP,velocity:['vx','vy','clockwiseDegreesFromRight'],runs:keep([...rows.values()])};
  }
  return {save,exportLog};
}

// Use the game's own dialog; don't navigate or unpause when the share sheet
// closes. Keep explicit download/copy actions even when file sharing exists.
export function addLogExport(content,journal){
  const button=document.createElement('button');
  button.className='dim';button.id='exportLog';button.textContent='导出对局记录';
  content.append(button);
  button.onclick=()=>{
    const report=journal.exportLog(), count=report.runs.length;
    const body=JSON.stringify(report);
    const file=new File([body],'greenhouse-'+Date.now()+'.json',{type:'application/json'});
    const previous=[...content.childNodes],sheet=content.parentElement;
    content.innerHTML='<p id="logStatus" class="tip" role="status"></p>'+
      '<div class="toggleLine"><button class="dim" id="downloadLog">保存文件</button>'+
      '<button class="dim" id="copyLog">复制记录</button></div>'+
      '<button class="metal" id="closeLog">返回</button>';
    const find=id=>content.querySelector('#'+id), status=find('logStatus');
    status.textContent=count?'最近 '+count+' 条对局或练习记录，含击球方向、操作和分数。仅保存在本机。':'还没有对局记录。发射第一球后即可导出。';
    if(report.runs.some(r=>r.dropped?.commands))status.textContent+='部分长局仅保留最近操作。';
    if(!count)content.querySelector('.toggleLine').remove();
    else{
      const data={files:[file]};
      let shareable=false;
      try{shareable=navigator.share&&navigator.canShare?.(data);}catch{/* Use save/copy. */}
      if(shareable){
        const share=document.createElement('button');
        share.id='shareLog';share.textContent='分享记录';share.className='dim';
        status.after(share);
        share.onclick=async()=>{
          try{await navigator.share(data);}
          catch(e){if(e.name!=='AbortError')status.textContent='分享不可用，请保存文件或复制记录。';}
        };
      }
      find('downloadLog').onclick=()=>{
        try{
          const a=document.createElement('a');
          a.href=URL.createObjectURL(file);a.download=file.name;a.hidden=true;
          content.append(a);a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        }catch{status.textContent='保存不可用，请复制记录。';}
      };
      find('copyLog').onclick=async()=>{
        try{
          await navigator.clipboard.writeText(body);
          status.textContent='记录已复制。';
        }catch{
          status.textContent='请长按下方记录，全选复制。';
          const field=content.querySelector('textarea')??document.createElement('textarea');
          field.style.cssText='user-select:text;-webkit-user-select:text;-webkit-touch-callout:default;width:100%;min-width:0;font-size:16px';
          field.value=body;field.readOnly=true;field.setAttribute('aria-label','对局记录');
          status.after(field);field.focus();field.select();
        }
      };
    }
    find('closeLog').onclick=()=>{
      content.replaceChildren(...previous);
      button.focus();
    };
    sheet.scrollTop=0;sheet.focus({preventScroll:true});
  };
}
