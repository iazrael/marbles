import test from 'node:test';
import assert from 'node:assert/strict';
import { access, cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const sha = 'a'.repeat(40);
test('production ships shifting pillars by default and keeps the prior editions distinct', async (t) => {
  const dir=await mkdtemp(join(tmpdir(),'marbles-release-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  for (const path of ['index.html','VERSION','src','prototype','assets','style.css']) {
    await cp(new URL(path,root),join(dir,path),{recursive:true});
  }
  await mkdir(join(dir,'scripts'));
  for(const file of ['build.mjs','build-split.mjs','split-page.mjs']) {
    await cp(new URL('scripts/'+file,root),join(dir,'scripts',file));
  }
  const run=(script)=>execFileSync(process.execPath,['scripts/'+script],{cwd:dir,env:{...process.env,GITHUB_SHA:sha}});
  const read=(path)=>readFile(join(dir,path),'utf8');
  const path='game-'+sha;
  const version=(await read('VERSION')).trim();
  run('build.mjs');
  run('build-split.mjs');

  const entry=await read('dist/index.html'), legacy=await read('dist/three-ball/index.html');
  const preview=await read('dist-split/index.html'), dual=await read('dist/double-ball/index.html');
  assert.ok(entry.includes('data-build="'+sha+'">v'+version));
  assert.match(entry,/<body data-shifting-pillars>/);
  assert.ok(entry.includes('击破所有花苞后可击中白荷'));
  assert.ok(!legacy.includes('白荷')&&!dual.includes('白荷'));
  assert.ok(entry.includes('./'+path+'/assets/rainforest.webp'));
  assert.ok(entry.includes('./'+path+'/assets/rainforest.avif'));
  assert.ok(!entry.includes('/assets/conservatory.webp'));
  assert.ok(!entry.includes('/assets/chrome.webp'));
  assert.match(entry,/<title>野生球台 · 回声一杆<\/title>/);
  assert.doesNotMatch(entry,/温室|银球/);
  for(const page of [legacy,dual]){
    assert.doesNotMatch(page,/雨林石潭|rainforest/);
    assert.match(page,/雨后温室/);
  }
  assert.ok(entry.includes('rel="modulepreload" href="./'+path+'/src/render.js"'));
  const bootSprites=['rainforest.avif','garden-core.webp'];
  const bootBytes=await Promise.all(bootSprites.map(async name=>{
    assert.ok(entry.includes('./'+path+'/assets/'+name));
    return (await readFile(join(dir,'dist',path,'assets',name))).length;
  }));
  assert.ok(bootBytes.reduce((a,b)=>a+b)<140000,'keep first-playable art under 140 KB');
  assert.ok(entry.includes('src="./'+path+'/src/boot.js"'));
  assert.match(entry,/id="launchText">按住蓄力/);
  assert.ok(dual.includes('data-build="'+sha+'">v1.4.0'));
  assert.ok(dual.includes('src="../'+path+'/prototype/boot.js"'));
  assert.ok(!dual.includes('data-shifting-pillars'));
  assert.ok(!entry.includes('试玩'));
  assert.ok(legacy.includes('data-build="'+sha+'">v1.3.0'));
  assert.ok(legacy.includes('src="../'+path+'/src/boot.js"'));
  assert.ok(!legacy.includes('data-shifting-pillars'));
  assert.match(preview,/v1\.4 试玩/);
  assert.ok(!preview.includes('data-three-ball='));
  assert.ok(preview.includes('src="./prototype/boot.js"'));
  for(const url of ['style.css','prototype/boot.js','assets/conservatory.webp','assets/rainforest.webp','src/boot.js']) {
    await access(join(dir,'dist',path,url));
  }
  for(const sprite of [
    'garden-flower','heart-bloom','lotus-pool-wave','lotus-rise','lotus-fall',
    'pollen-pod','pollen-hit','pollen-dust','borrow-mushroom','borrow-mushroom-motion',
  ]) await access(join(dir,'dist',path,'assets',sprite+'.webp'));
  for(const page of ['', 'three-ball']) for (const sprite of ['pollen-pod','borrow-mushroom']) {
    await assert.rejects(access(join(dir,'dist',page,'assets',sprite+'.webp')),
      'botanical choice thumbs must load only from the versioned runtime');
  }
  for(const page of ['', 'three-ball']) for(const part of ['coil','magnet','vine']) await access(join(dir,'dist',page,'assets',part+'.webp'));
});
