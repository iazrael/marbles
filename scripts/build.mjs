import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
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
  .replace('三颗银球，三盏花灯', '三颗银球，击破花苞，打中白荷')
  .replace('点亮三盏花灯', '击破花苞 0 / 3')
  .replace('左侧琥珀坡道，顶部三盏花灯', '左侧琥珀坡道，击破所有花苞后可击中白荷');
await writeFile(new URL('index.html', out),
  shell(shifting, './'+runtime, version, './src/boot.js')
    .replace('</head>', '<link rel="preload" href="./'+runtime+'assets/conservatory-shift.webp" as="image">\n</head>'));
await writeFile(new URL('three-ball/index.html', out),
  shell(html, '../'+runtime, '1.3.0', './src/boot.js'));
await writeFile(new URL('double-ball/index.html', out),
  shell(splitPage(html, {official:true}).replace('data-three-ball="./three-ball/"','data-three-ball="../three-ball/"'),
    '../'+runtime, '1.4.0', './prototype/boot.js'));
for (const path of ['style.css','src','prototype','assets']) {
  await cp(new URL(path, root), new URL(runtime+path, out), {recursive:true});
}
// Both three-ball editions keep document-relative choice card thumbnails.
for (const page of ['', 'three-ball/']) {
  await mkdir(new URL(page+'assets/', out), {recursive:true});
  for (const part of ['coil','magnet','vine',...(page===''?['storm-vine']:[])]) {
    const name = 'assets/'+part+'.webp';
    await cp(new URL(name, root), new URL(page+name, out));
  }
}
console.log(fileURLToPath(out));
