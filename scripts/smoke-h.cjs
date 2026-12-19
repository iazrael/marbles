// Optional: NODE_PATH=<folder containing playwright-core> node scripts/smoke-h.cjs URL EVIDENCE_DIR
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const [url,dir]=process.argv.slice(2);
(async()=>{fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{for(const [w,variant] of [[393,'win'],[320,'creek'],[320,'loss']]){
 const c=await browser.newContext({viewport:{width:w,height:w===320?568:852},isMobile:true,hasTouch:true,reducedMotion:w===320?'reduce':'no-preference'});const page=await c.newPage();let errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{let t=1000;const pending=[];requestAnimationFrame=f=>pending.push(f);window.advance=n=>{for(let k=0;k<n;k++){t+=1000/120+.001;for(const f of pending.splice(0))f(t);}};Object.defineProperty(performance,'now',{value:()=>t});});
 await page.goto(url);await page.waitForFunction(()=>document.querySelector('#boot').hidden,null,{polling:50});const advance=n=>page.evaluate(n=>advance(n),n);
 const cd=await c.newCDPSession(page);
 async function touch(id,down){const b=await page.locator('#'+id).boundingBox();assert.ok(b,id);await cd.send('Input.dispatchTouchEvent',{type:down?'touchStart':'touchEnd',touchPoints:down?[{x:b.x+b.width/2,y:b.y+b.height/2}]:[]});}
 const tap=async id=>{await touch(id,true);await touch(id,false);};
 await advance(4);await tap('launch');let t=0;
 const seq=variant==='win'?[[188,'left'],[297,'left'],[491,'right'],[599,'left'],[713,'right'],[846,'left']]:variant==='creek'?[[228,'left'],[396,'right']]:[];
 for(const [at,side] of seq){await advance(at-t);await touch(side,true);await advance(10);await touch(side,false);t=at+10;}
 if(variant==='loss'){for(let i=0;i<4;i++){await advance(370);let ph=await page.locator('#stage').getAttribute('data-phase');if(ph==='over')break;assert.equal(ph,'ready');await tap('launch');}}
 else if(variant==='win'){await advance(150);}
 else {await advance(100);await tap('pause');}
 const title=await page.locator('#heading').textContent();
 console.log(w,variant,title,await page.locator('#goal').textContent(),errors);
 if(!title){await tap('pause');await tap('exportLog');await page.waitForTimeout(180);const dl=page.waitForEvent('download');await tap('downloadLog');await(await dl).saveAs(dir+'/failure.json');}
 assert.equal(title,variant==='win'?'三阵盛放':variant==='loss'?'雨歇了':'已暂停');
 const out=path.join(dir,w+'-'+variant);
 await page.screenshot({path:out+'.png',scale:'css'});await tap('exportLog');await page.waitForTimeout(180);
 const dl=page.waitForEvent('download');await tap('downloadLog');await(await dl).saveAs(out+'.json');
 const log=JSON.parse(fs.readFileSync(out+'.json')).runs[0];
 if(variant==='creek')assert.ok(log.events.some(e=>e.extras?.some(x=>x.precision)));
 if(variant!=='creek'){await tap('closeLog');await tap('again');await advance(3);assert.equal(await page.locator('#stage').getAttribute('data-phase'),'ready');}
 assert.deepEqual(errors,[]);await c.close();
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
