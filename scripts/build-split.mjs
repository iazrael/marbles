// Standalone non-scoring preview; no public three-ball navigation.
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {splitPage} from './split-page.mjs';
const root=new URL('../',import.meta.url);
const out=new URL('dist-split/',root);
await mkdir(out,{recursive:true});
const html=splitPage(await readFile(new URL('index.html',root),'utf8'))
  .replace('id="buildVersion">本地版','id="buildVersion">v1.4 试玩');
await writeFile(new URL('index.html',out),html);
for(const path of ['prototype','assets','style.css','src']){
  await cp(new URL(path,root),new URL(path,out),{recursive:true});
}
console.log(out.pathname);
