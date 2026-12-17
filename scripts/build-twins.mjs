import {cp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {splitPage} from './split-page.mjs';
const root=new URL('../',import.meta.url),out=new URL('dist-twins/',root);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
const html=splitPage(await readFile(new URL('index.html',root),'utf8'))
  .replaceAll('双珠共鸣','双珠护航')
  .replace('./prototype/boot.js','./prototype/twins-play.js')
  .replace('id="buildVersion">本地版','id="buildVersion">D')
  .replace('id="buildMode">标准','id="buildMode">试玩')
  .replace('试一球','开球')
  .replace('松开发射','')
  .replace('href="./assets/conservatory.webp" as="image"','href="./assets/rainforest.avif" as="image" type="image/avif"')
  .replace('id="releaseHint"></span>','id="releaseHint">两颗球各击中白荷一次，可互救一次。</span>');
await writeFile(new URL('index.html',out),html);
for(const path of ['prototype','assets','style.css','src'])await cp(new URL(path,root),new URL(path,out),{recursive:true});
console.log(out.pathname);
