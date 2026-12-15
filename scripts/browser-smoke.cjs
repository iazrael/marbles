// Optional visual regression run. Serve dist on localhost first; see README.
// This script controls the frame and plunger clocks, never the game state.
const assert=require('node:assert/strict');
const {mkdirSync,readFileSync}=require('node:fs');
const {chromium}=require('playwright-core');
const port=Number(process.env.PORT||8080);
assert.ok(Number.isInteger(port)&&port>0&&port<=65535);
const target=process.env.LEGACY_URL||'http://127.0.0.1:'+port+'/three-ball/';
mkdirSync('qa-output',{recursive:true});

async function check(browser,width,height,reduce){
  const page=await browser.newPage({
    viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,
    reducedMotion:reduce?'reduce':'no-preference'
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url());});
  await page.addInitScript(()=>{
    // 20 Hz on small screens, 60 Hz otherwise. Preserve the 120 Hz solver.
    let q=[],t=1000,shift=0;
    window.pull=ms=>shift+=ms;
    window.requestAnimationFrame=cb=>q.push(cb);
    window.advance=steps=>{
      while(steps>0){
        const n=Math.min(innerWidth>=430?2:6,steps),callbacks=q;
        q=[];t+=n*1000/120;
        for(const cb of callbacks)cb(t);
        steps-=n;
      }
    };
    Object.defineProperty(performance,'now',{value:()=>t+shift});
    localStorage.setItem('wild.pinball.oneHand','1');
    localStorage.setItem('wild.pinball.muted','1');
    localStorage.setItem('wild.pinball.best','934777');
  });
  const advance=n=>page.evaluate(n=>window.advance(n),n);
  const shot=name=>page.screenshot({path:'qa-output/'+width+'-'+name+'.png'});
  const text=id=>page.locator('#'+id).textContent();
  const phase=()=>page.locator('#stage').getAttribute('data-phase');
  async function tap(selector){
    const b=await page.locator(selector).boundingBox();
    assert.ok(b,selector);
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function flip(steps){
    await page.keyboard.down('ArrowRight');
    await advance(steps);
    await page.keyboard.up('ArrowRight');
  }
  async function ready(query){
    await page.goto(target+query);
    await page.waitForFunction(()=>document.getElementById('boot').hidden,undefined,{polling:40,timeout:10000});
    await page.evaluate(()=>{window.advance(1);window.advance(1);});
    const [b,v,p]=await Promise.all(['balls','buildInfo','pause'].map(id=>page.locator('#'+id).boundingBox()));
    assert.ok(v.x>=b.x+b.width && v.x+v.width<=p.x && p.x+p.width<=width);
  }
  async function choose(name){
    await page.waitForTimeout(350); // allow CSS sheet animation to settle
    if(name==='vine')await shot('choices-vine');
    await tap('[data-part='+name+']');
    await advance(15);
    assert.equal(await phase(),'ready');
  }
  async function lastShot(){
    const result=await text('content');
    const storage=()=>page.evaluate(()=>JSON.stringify(localStorage));
    const original=await storage();
    async function exported(){
      const downloaded=page.waitForEvent('download');
      await tap('#exportStats');
      const file=await downloaded;
      return JSON.parse(readFileSync(await file.path(),'utf8'));
    }
    const before=await exported();
    assert.equal(before.score,11350);
    assert.ok(await page.locator('#lastShot').isVisible());
    await tap('#lastShot');await advance(1);
    assert.equal(await phase(),'playing');
    assert.equal(await page.locator('#score').isVisible(),false);
    await shot('last-shot');
    // No input: a missed attempt, never a demo that plays for us.
    await advance(240);await page.waitForTimeout(350);
    assert.match(await text('content'),/没接到/);
    await shot('last-miss');
    await tap('#retryShot');await advance(1);await advance(48+52);
    assert.equal(await text('coach'),'');await shot('last-tap-cue');
    await tap('#right'); // one hand, real 4-tick minimum pulse
    await advance(53);
    assert.match(await text('goal'),/盛放/);
    assert.equal(await phase(),'playing');
    await shot('last-bloom');
    await advance(210);await page.waitForTimeout(350);
    assert.equal(await text('retryShot'),'再练一球');
    assert.equal(await text('heading'),'温室盛放');
    await shot('last-success');
    await tap('#retryShot');await advance(1);await advance(48+20);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await advance(300);assert.equal(await phase(),'paused');
    assert.equal(await page.locator('#exportStats').count(),0);
    await page.waitForTimeout(350);await tap('#hand');await tap('#continue');
    await advance(1);await advance(32);
    await page.keyboard.down('ArrowLeft');await advance(18);await page.keyboard.up('ArrowLeft');
    await advance(248);await page.waitForTimeout(350);
    assert.equal(await text('heading'),'温室盛放');
    await tap('#retryShot');await advance(1);
    await tap('#pause');await page.waitForTimeout(350);
    await tap('#hand');await tap('#backToResult');
    assert.equal(await phase(),'over');
    assert.equal(await text('content'),result);
    assert.equal(await storage(),original);
    assert.deepEqual(await exported(),before);
  }
  for(const [query,label] of [
    ['?classic=1','经典'],['?classic=1&aim=1&observe=1','经典·教+录'],
    ['?aim=0','机心'],['?observe=1','机心·教+录'],['','机心·教学']
  ]){
    await ready(query);
    assert.equal(await text('buildMode'),label);
    if(!query)await shot('ready');
    await tap('#pause');
    assert.equal(await page.locator('#exportStats').count(),Number(query.includes('observe=1')));
    await page.waitForTimeout(350);await tap('#continue');await advance(1);
    await tap('#launch');await advance(8);
    assert.equal(await phase(),'playing');
  }
  for(const wait of [44,92,54]){
    await ready('?observe=1');
    await tap('#launch');await flip(500);
    assert.match(await text('coach'),/早拍打灯/);
    assert.ok(await page.locator('#coach').evaluate(e=>e.clientHeight<=parseFloat(getComputedStyle(e).lineHeight)+1));
    if(wait===44)await shot('held');
    await advance(wait);
    if(wait!==54)await shot(wait===44?'lamp':'ramp');
    await flip(18);
    if(wait===54){
      await advance(48);assert.match(await text('goal'),/开启中/);await shot('opening');
      await advance(69);assert.equal(await text('goal'),'');assert.equal(await text('coach'),'');await shot('heart');
      await flip(18);await advance(32);
      assert.match(await text('feedback'),/盛放/);await shot('bloom');
      await advance(29);await shot('return-track');
      const pixels=()=>page.evaluate(()=>document.getElementById('field').toDataURL());
      await tap('#pause');
      const frozen=await pixels();
      await advance(240);
      assert.ok(await pixels()===frozen,'mid-track pause changed the playfield');
      await page.waitForTimeout(350);await tap('#continue');await advance(1);
      await advance(32);await shot('return-exit');
      await advance(47);await shot('return-left');
      assert.equal(await text('coach'),'');
      await tap('#left');await advance(24);await shot('return-counter');
      await advance(125);
      // A genuine hit on a new lamp, not an extra award for riding the rail.
      assert.match(await text('goal'),/花灯 1|花灯 2|机心开启中/);
    }else{
      await advance(68);
      assert.match(await text('goal'),wait===44?/还差一盏/:/已充电/);
    }
  }
  // Same cold launch and no score injection. Use the actual selection
  // sheet, then a single physical input stream per module.
  for(const role of ['coil','magnet','vine']){
    await ready('?observe=1');
    await tap('#launch');await advance(495);
    await choose(role==='magnet'?'magnet':'coil');
    if(role==='coil'){
      await page.keyboard.down('Space');
      await page.evaluate(()=>window.pull(134.4));
      await page.keyboard.up('Space');
      await advance(227);await flip(18);await advance(73);
      assert.equal(await text('coach'),'');
      await shot('seed-coil');
      await advance(50);assert.match(await text('goal'),/开启中/);
      await shot('seed-coil-chain');
    }else if(role==='magnet'){
      await tap('#launch');
      await page.keyboard.down('ArrowRight');await advance(178); // one hand: either side
      await shot('magnet-ready');
      await advance(52);await shot('magnet-skip');
      await advance(370);assert.equal(await text('coach'),'');
      await shot('magnet-held');
      await page.keyboard.up('ArrowRight');
      await advance(62);await flip(18);await advance(80);
      assert.match(await text('goal'),/还差一盏/);
    }else{
      await tap('#launch');await advance(600);await choose('vine');
      await tap('#launch');await advance(655);
      await shot('vine-arrival');
      await advance(25);await tap('#right');await advance(16);
      await shot('seed-vine');
      await advance(40);assert.match(await text('goal'),/开启中/);
      await shot('seed-vine-chain');
    }
  }
  for(const part of ['coil','magnet']){
    const coil=part==='coil';
    await ready('?observe=1');
    await tap('#launch');await advance(495);
    assert.equal(await phase(),'choice');
    await page.waitForTimeout(350);await shot('choices');await choose(part);
    await page.keyboard.down('Space');
    await page.evaluate(n=>window.pull(n),coil?120:134.4);
    await page.keyboard.up('Space');
    await advance(coil?251:153);await flip(18);await advance(coil?157:66);
    if(coil)assert.equal(await text('feedback'),'');
    else assert.match(await text('feedback'),/牵引/);
    await shot(part);
    await advance(700);assert.equal(await phase(),'choice');await choose('vine');
    await tap('#launch');
    if(!coil){
      await advance(450);assert.equal(await phase(),'ready');await tap('#launch');
    }
    await advance(coil?550:410);
    assert.match(await text('feedback'),/藤/);await shot('vine-'+part);
    await advance(300);assert.equal(await phase(),'over');
    assert.equal(await page.evaluate(()=>localStorage.getItem('wild.pinball.best')),'934777');
    assert.equal(await page.evaluate(()=>localStorage.getItem('wild.pinball.best.heart')),'11350');
    await page.waitForTimeout(350);await shot('final-'+part);
    if(coil)await lastShot();
    await tap('#again');await advance(2);assert.equal(await phase(),'ready');
  }
  assert.deepEqual(errors,[]);await page.close();
  console.log(width+'×'+height+(reduce?' reduced':'')+': OK');
}

(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN
    ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'});
  try{
    for(const [w,h,reduce] of [[393,852,false],[320,568,true],[430,932,false],[1024,850,false]]){
      await check(browser,w,h,reduce);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
