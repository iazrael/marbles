import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const out = new URL('dist/', root);
const sha = process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: fileURLToPath(root), encoding: 'utf8',
}).trim();
if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('Expected a full build commit SHA');

const version = (await readFile(new URL('VERSION', root), 'utf8')).trim();
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected a numeric release version');

await rm(out, {recursive:true, force:true});
await mkdir(out, {recursive:true});
const html = await readFile(new URL('index.html', root), 'utf8');
const runtime = 'src-' + sha;
const styles = 'style-' + sha + '.css';
await writeFile(new URL('index.html', out), html
  .replace('id="buildVersion">本地版', 'id="buildVersion" title="构建 ' + sha.slice(0, 7) + '" data-build="' + sha + '">v' + version)
  .replace('./style.css"', './' + styles + '"')
  .replace('./src/boot.js', './' + runtime + '/boot.js'));
for (const [source, dest] of [['style.css', styles], ['src', runtime], ['assets', 'assets']]) {
  await cp(new URL(source, root), new URL(dest, out), {recursive:true});
}
console.log(fileURLToPath(out));
