import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const out = new URL('dist/', root);
await rm(out, {recursive:true, force:true});
await mkdir(out, {recursive:true});
for (const entry of ['index.html', 'style.css', 'src', 'assets']) {
  await cp(new URL(entry, root), new URL(entry, out), {recursive:true});
}
console.log(fileURLToPath(out));
