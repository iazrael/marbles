// Run: git worktree add --detach ../marbles-base af8b412
//      node scripts/compare.mjs ../marbles-base
// No self-generated golden files. Pin the old sources, then run both solvers
// in the SAME JS engine to avoid cross-engine Math rounding false positives.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { replay } from './replay.mjs';

if(!process.argv[2])throw Error('Pass a separate checkout of af8b412');
const src=pathToFileURL(resolve(process.argv[2],'src')+'/');
const pinned={
  'physics.js':'bb525d89b93367b2b5ccd0259c02928137b0e75da78ac5f91a7827e51533e8e4',
  'contract.js':'effb9c17e1abd25476bdcb764097cbf0e06f06bd00d0e7cfb544b540ce9c1834',
  'rules.js':'1f569d9265251d07e58e1c8c5e771ce23393e0f4d2b7534194647bd7d0ea7807'
};
for(const [file,hash] of Object.entries(pinned)){
  const data=await readFile(new URL(file,src),'utf8');
  if(createHash('sha256').update(data.replaceAll('\r\n','\n')).digest('hex')!==hash)
    throw Error('Not af8b412: '+file);
}
const {createPhysics}=await import(new URL('physics.js',src));
const logic=await import(new URL('rules.js',src));
const sample=({launch,step,state:{ball:b,angles:a}})=>
  [launch,step,b.mode,b.progress,b.x,b.y,b.vx,b.vy,a[0],a[1]];

let games=0,steps=0;
for(const choices of [['coil','vine'],['magnet','vine'],['coil','magnet'],['magnet','coil']]){
  for(let force=0;force<=100;force++){
    const plan={choices,launches:Array(6).fill({power:force/100})};
    const frames=[];
    const ref=replay(plan,{physics:createPhysics,logic,onStep:f=>frames.push(sample(f))});
    if(ref.game.phase!=='over')throw Error('Incomplete baseline');
    for(const aim of [false,true]){
      const label=JSON.stringify({choices,force,aim});
      let frame=0,diverged='';
      const actual=replay(plan,{aim,observe:true,onStep:f=>{
        const row=sample(f),expected=frames[frame++];
        if(!diverged&&(!expected||row.some((v,i)=>v!==expected[i])))
          diverged=JSON.stringify({expected,row});
      }});
      for(let i=0;i<Math.max(ref.events.length,actual.events.length);i++){
        const before=ref.events[i],after=actual.events[i];
        if(!equal(before,after))throw Error(label+' first event '+i+': '+JSON.stringify({before,after}));
      }
      if(diverged||frame!==frames.length)throw Error(label+' first frame '+diverged+' total '+frame+'/'+frames.length);
      if(!equal(ref.game,actual.game))throw Error(label+' final '+JSON.stringify([ref.game,actual.game]));
      if(actual.stats.totals.shots)throw Error(label+' passive hit counted');
    }
    steps+=frames.length;
    games++;
  }
}
console.log(games+' full runs, '+steps+' steps × A/B: identical trajectories, event streams & results.');
