// Run against the served dist-split/ build. Only the browser frame clock is
// controlled; touch inputs use actual Chrome hit testing and the shipping DOM.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const url=process.argv[2]||'http://127.0.0.1:18729/';
const output=process.argv[3]||'/tmp/marbles-140-devQA';

async function run(browser,width,height,opening,single){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
    reducedMotion:single?'reduce':'no-preference'});
  const page=await context.newPage();
  const issues=[];
  page.on('pageerror',e=>{issues.push(e.message);console.error(e.message);});
  page.on('response',r=>{if(r.status()>=400)issues.push(r.url());});
  await page.addInitScript(()=>{
    let queue=[],stamp=1000;
    window.requestAnimationFrame=f=>queue.push(f);
    window.advance=ticks=>{
      do{
        const n=Math.min(ticks,6);
        stamp+=n*1000/120;
        const calls=queue;queue=[];
        calls.forEach(fn=>fn(stamp));
        ticks-=n;
      }while(ticks>0);
    };
  });
  await page.goto(url);
  await page.waitForFunction(()=>document.querySelector('#boot').hidden,null,{polling:25,timeout:6000});
  const advance=ticks=>page.evaluate(n=>window.advance(n),ticks);
  const shot=n=>page.screenshot({path:output+'/'+width+'-'+n+'.png'});
  const stage=page.locator('#stage');
  const phase=async p=>assert.equal(await stage.getAttribute('data-phase'),p);
  const glass=async m=>assert.equal(await stage.getAttribute('data-glass'),m);
  const tap=async id=>{
    const box=await page.locator('#'+id).boundingBox();
    assert.ok(box,id);
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  };
  const left={x:width*.18,y:height*.82,id:1},right={x:width*.82,y:height*.82,id:2};
  const session=await context.newCDPSession(page);
  const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  await phase('ready');await shot('ready');
  if(single){
    await tap('pause');await tap('hand');await tap('sound');await tap('continue');await phase('ready');
  }
  await tap('launch');await advance(0);await phase('playing');
  await advance(110);await glass('cracked');await shot('cracked');
  await advance(118+(opening-228)*2.5);await shot('cue');
  await page.touchscreen.tap(left.x,left.y);
  await advance(2.5+330-opening-1);
  await glass(opening===267?'left':'right');await shot('shatter');
  await touch('touchStart',...single?[left]:[left,right]);
  await advance(54);await shot('twin');
  await advance(516);await shot('caught');
  if(!single){
    await touch('touchEnd',left);await advance(60);
    await touch('touchEnd',right);await advance(20);
    await page.touchscreen.tap(left.x,left.y);await advance(36);
    await page.touchscreen.tap(right.x,right.y);await advance(68);
  }else{
    await touch('touchEnd',left);await advance(74);
    await page.touchscreen.tap(left.x,left.y);await advance(58);
  }
  await glass('pair');await advance(80);await shot('bloom');
  await advance(64);await phase('over');await shot('result');
  await tap('retryShot');await advance(0);await phase('playing');await glass('ready');
  await touch('touchStart',left);await advance(40);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await phase('paused');await touch('touchCancel');
  await advance(510);await glass('ready');await shot('paused');
  await tap('continue');await advance(0);await advance(510);await phase('over');await glass('miss');
  await tap('retryShot');await advance(0);await advance(110);await glass('cracked');
  await tap('pause');await phase('paused');await tap('retryShot');await glass('ready');
  assert.deepEqual(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]),[]);
  assert.deepEqual(issues,[]);
  console.log({width,height,opening,single,passed:true});
  await context.close();
}
(async()=>{
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({channel:'chrome'});
  try{
    await run(browser,393,852,267,false);
    await run(browser,320,568,279,true);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
