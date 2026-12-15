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

function shell(page, base, label, script) {
  return page
    .replace('id="buildVersion">本地版', 'id="buildVersion" title="构建 '+sha.slice(0,7)+'" data-build="'+sha+'">v'+label)
    .replace('./style.css"', base+'style.css"')
    .replace('./assets/conservatory.webp"', base+'assets/conservatory.webp"')
    .replace(script+'"', base+script.slice(2)+'"');
}

await writeFile(new URL('index.html', out),
  shell(splitPage(html, {official:true}), './'+runtime, version, './prototype/boot.js'));
await writeFile(new URL('three-ball/index.html', out),
  shell(html, '../'+runtime, '1.3.0', './src/boot.js'));
for (const path of ['style.css','src','prototype','assets']) {
  await cp(new URL(path, root), new URL(runtime+path, out), {recursive:true});
}
// Three-ball's choice cards were authored with document-relative image URLs.
await mkdir(new URL('three-ball/assets/', out), {recursive:true});
for (const part of ['coil','magnet','vine']) {
  const name = 'assets/'+part+'.webp';
  await cp(new URL(name, root), new URL('three-ball/'+name, out));
}
console.log(fileURLToPath(out));
