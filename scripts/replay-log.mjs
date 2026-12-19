// Offline playback of the current greenhouse or the isolated last-shot drill.
// Only actions are fed to the solver. Hits, events, scores and positions are
// comparisons, never state patches; report the earliest observed divergence.
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { STEP } from '../src/contract.js';
import { createPhysics } from '../src/physics.js';
import { createLastShot } from '../src/last-shot.js';
import { createTrace } from '../src/game-log.js';
import { newRun, canHitHeart, tick, fire, choose, scoringOrder, applyHit } from '../src/rules.js';

export function simulate(log){
  const {layoutSeed,practice,retry,reduced,commands,ticks}=log;
  if(log.dropped?.commands)throw Error('Truncated inputs; original start is missing');
  if(!Number.isInteger(ticks)||ticks<0||ticks>2400000||!Array.isArray(commands)||commands.length>4096)
    throw Error('Invalid or oversized replay');
  if(!practice&&(!Number.isInteger(layoutSeed)||layoutSeed<0||layoutSeed>0xffffffff))
    throw Error('Missing rack seed');
  const trace=createTrace({practice});
  const options={matchH:log.matchH===true,polish:true,shifting:true,flowerRoutes:log.flowerRoutes===true,gardenRacks:log.gardenRacks===true,layoutSeed,onImpact:trace.impact};
  const run=newRun(options), p=practice?null:createPhysics(options);
  const drill=practice?createLastShot({retry,reduced,onImpact:trace.impact}):null;
  let mask=0,power=0,next=0;
  for(let t=0;t<=ticks;t++){
    const invalid=()=>{throw Error('Invalid action at tick '+t);};
    while(next<commands.length&&commands[next][0]===t){
      const [,op,a,b]=commands[next++];
      if(op!=='input')trace.action(op,a,b);
      switch(op){
        case 'input':
          if(!Number.isInteger(a)||a<0||a>3||!Number.isFinite(b)||b<0||b>1)invalid();
          mask=a;power=b;
          break;
        case 'launch':
          if(!p||!Number.isFinite(a)||a<0||a>1||b!==run.number||!fire(run))invalid();
          p.launch(a,{feed:log.openingFeed===true&&run.saver});
          break;
        case 'choose':
          if(!p||!choose(run,a))invalid();
          p.park();
          break;
        case 'pause':case 'release':case 'resume':p?.cancelHold();break;
        case 'hand':break; // Input masks already include single-thumb mapping.
        default:invalid();
      }
    }
    if(t===ticks)break;
    const input={left:!!(mask&1),right:!!(mask&2),power,lit:run.lit,
      modules:run.modules,shield:run.shield&&!run.saver,
      heart:run.matchH?!!run.route&&run.arrived:canHitHeart(run),route:run.route,returnRail:!run.flowerRoutes&&run.blooms===0};
    trace.begin(input,drill?.state??p.state);
    if(drill){
      if(drill.phase!=='playing')invalid();
      for(const e of drill.step(input))trace.event(e);
      continue;
    }
    if(run.phase!=='ready'&&run.phase!=='playing')invalid();
    const contacts=p.step(STEP,input);
    trace.rack(p.state.pillars);
    tick(run,STEP,p.state.ball.mode);
    for(const e of scoringOrder(run,contacts,p.flips)){
      const extras=applyHit(run,e,p.state.pillars.posts);
      trace.event(e,run,extras);
      for(const extra of extras){if(run.matchH&&extra.type==='root_return')p.rootFromHit();p.pillars.onEvent(extra);}
      if(run.matchH&&run.phase==='over')break;
      if(e.type==='drain'&&run.phase==='ready')p.park();
    }
  }
  if(next!==commands.length)throw Error('Unconsumed or out-of-order commands');
  const result=trace.snapshot(drill?.result?.reason??(run.matchH&&run.blooms===3?'won':run.phase));
  if(!result)throw Error('Missing launch');
  return JSON.parse(JSON.stringify(result));
}

function same(a,b,key=''){
  if(a===b)return true;
  // Accommodate tiny trig/rounding differences only in geometric fields.
  if(typeof a==='number'&&typeof b==='number'){
    if(['x','y','in','out','v','angles'].includes(key))return Math.abs(a-b)<.011;
    if(key==='position')return Math.abs(a-b)<1e-6;
  }
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  return Object.keys(a).length===Object.keys(b).length&&
    Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k],Array.isArray(a)?key:k));
}

export function verifyLog(log,build,{allowDifferentBuild=false}={}){
  const different=log.build!==build;
  if(different&&!allowDifferentBuild)throw Error('Build mismatch: expected '+log.build+', checkout '+build);
  const actual=simulate(log);
  let first;
  for(const key of ['hits','events']){
    // A storage-limited export may intentionally carry fewer rows than the
    // recorder generated. Omitted + present must still equal the actual total.
    const expected=log[key];
    if(!Array.isArray(expected)||expected.length>1024||!Number.isInteger(log.dropped[key])||
      log.dropped[key]<0||log.dropped[key]>actual.dropped[key]+actual[key].length)
      throw Error('Invalid '+key+' series');
    const trimmed=Math.max(0,log.dropped[key]-actual.dropped[key]);
    const got=actual[key].slice(trimmed);
    actual.dropped[key]+=trimmed;
    for(let i=0;i<Math.max(expected.length,got.length);i++){
      if(!same(expected[i],got[i])){
        const t=Math.min(expected[i]?.t??Infinity,got[i]?.t??Infinity);
        if(!first||t<first.t)first={t,key,expected:expected[i],got:got[i]};
        break;
      }
    }
  }
  if(first)throw Error('Divergence at tick '+first.t+': '+JSON.stringify(first));
  for(const key of ['ball','launch','score','end','dropped']){
    if(!same(log[key],actual[key]))throw Error('Divergence at final tick '+log.ticks+': '+key);
  }
  if(!['paused','playing','restarted'].includes(log.status)&&actual.status!==log.status)
    throw Error('End status mismatch '+actual.status+' vs '+log.status);
  return {build:log.build,differentBuild:different,practice:log.practice,ticks:log.ticks,
    hits:log.hits.length,events:log.events.length,score:log.score,dropped:log.dropped};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [file,...args]=process.argv.slice(2);
  if(!file||!statSync(file).isFile()||statSync(file).size>3000000)throw Error('Expected game log file under 3 MB');
  const report=JSON.parse(readFileSync(file,'utf8'));
  if(report.schema!==1||report.hz!==1/STEP||!Array.isArray(report.runs)||!report.runs.length||report.runs.length>5)
    throw Error('Unsupported or empty game log');
  const build=execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('../',import.meta.url),encoding:'utf8'}).trim();
  const run=args.find(a=>a.startsWith('--run='))?.slice(6);
  const indices=run===undefined?report.runs.keys():[Number(run)];
  for(const i of indices){
    try{
      const result=verifyLog(report.runs[i],build,{allowDifferentBuild:args.includes('--allow-different-build')});
      console.log('Run',i,'matched',JSON.stringify(result));
    }catch(error){
      console.error('Run',i,error.message);
      process.exitCode=1;
    }
  }
}
