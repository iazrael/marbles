import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { splitPage } from './split-page.mjs';

const root = new URL('../', import.meta.url);
const out = new URL('dist/', root);
const sha = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: fileURLToPath(root), encoding: 'utf8',
}).trim();
if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('Expected a full build commit SHA');

const version = (await readFile(new URL('VERSION', root), 'utf8')).trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected a numeric release version');

await rm(out, {recursive:true, force:true});
const runtime = 'game-' + sha + '/';
const html = await readFile(new URL('index.html', root), 'utf8');
await mkdir(new URL(runtime, out), {recursive:true});
await mkdir(new URL('three-ball/', out), {recursive:true});
await mkdir(new URL('double-ball/', out), {recursive:true});

function shell(page, base, label, script) {
  return page
    .replace('id="buildVersion">本地版', 'id="buildVersion" title="构建 '+sha.slice(0,7)+'" data-build="'+sha+'">v'+label)
    .replace('./style.css"', base+'style.css"')
    .replace('./assets/conservatory.webp"', base+'assets/conservatory.webp"')
    .replace(script+'"', base+script.slice(2)+'"');
}

const shifting = html
  .replace('<body>', '<body data-shifting-pillars>')
  .replaceAll('雨后温室','雨林石潭')
  .replace('三颗银球，三盏花灯。在雨后的温室里种下会改变球路的机关。','三颗琥珀珠，击破花苞，打中白荷。借助雨林里的花、菇和藤改变球路。')
  .replace('点亮三盏花灯', '击破花苞 0 / 3')
  .replace('温室弹珠台，左侧琥珀坡道，顶部三盏花灯', '雨林弹珠台，左侧树根坡道，击破所有花苞后可击中白荷');
// Fetch the module graph in parallel with the table rather than waiting for
// boot → main → physics → render → garden in series. Archives keep their shell.
const modules=(await readdir(new URL('src/', root))).filter(name=>name.endsWith('.js')&&name!=='two-leaf-art.js').sort();
const hints=[
  ...modules.map(name=>`<link rel="modulepreload" href="./${runtime}src/${name}">`),
  `<link rel="preload" href="./${runtime}assets/garden-core.webp" as="image">`,
].join('\n');
// Picture selects just one plate. Reuse currentSrc for the surrounding glass.
const picture=`<picture hidden>
<source type="image/avif" srcset="./${runtime}assets/rainforest.avif">
<img id="shiftPlate" alt="" fetchpriority="high" src="./${runtime}assets/rainforest.webp">
</picture>`;
await writeFile(new URL('index.html', out),
  shell(shifting, './'+runtime, version, './src/boot.js')
    .replace(/<link rel="preload" [^>]+conservatory\.webp" as="image">/, hints)
    .replace('<body data-shifting-pillars>', '<body data-shifting-pillars>\n'+picture));
await writeFile(new URL('three-ball/index.html', out),
  shell(html, '../'+runtime, '1.3.0', './src/boot.js'));
await writeFile(new URL('double-ball/index.html', out),
  shell(splitPage(html, {official:true}).replace('data-three-ball="./three-ball/"','data-three-ball="../three-ball/"'),
    '../'+runtime, '1.4.0', './prototype/boot.js'));
for (const path of ['style.css','src','prototype','assets']) {
  await cp(new URL(path, root), new URL(runtime+path, out), {recursive:true});
}
// Retain the classic URL scheme for legacy choices and the shared rescue vine.
for (const page of ['', 'three-ball/']) {
  await mkdir(new URL(page+'assets/', out), {recursive:true});
  for (const part of ['coil','magnet','vine']) {
    const name = 'assets/'+part+'.webp';
    await cp(new URL(name, root), new URL(page+name, out));
  }
}
// Standalone gameplay trials are shipped as static files, never loaded by the
// official table. A checkout without the optional trial bundle still builds.
const playtest = new URL('playtest/', root);
const trialEntries = await readdir(playtest).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
if (trialEntries) {
  for (const slot of ['a','b','c','d','e']) {
    const entry = await readFile(new URL(slot+'/index.html', playtest), 'utf8');
    if (!entry.includes('<title>')) throw new Error('Missing playtest title: '+slot);
  }
  await cp(playtest, new URL('playtest/', out), {recursive:true});
}
console.log(fileURLToPath(out));
