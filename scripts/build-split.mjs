// This directory, not dist/, is the standalone non-scoring prototype.
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const out=new URL('dist-split/',root);
await mkdir(out,{recursive:true});
const html=(await readFile(new URL('index.html',root),'utf8'))
  .replace('野生球台 · 雨后温室</title>','雨后温室 · 双珠共鸣</title>')
  .replace('./src/boot.js','./prototype/boot.js')
  .replace('三颗银球，三盏花灯。在雨后的温室里种下会改变球路的机关。','击碎花灯，让银球和露珠一同点亮机心。')
  .replace('最后一拍','双珠共鸣')
  .replace('练习 · 不计分','试玩 · 不计分')
  .replace('按住蓄力','试一球')
  .replace('<span class="meter"><i></i></span>','')
  .replace('松开发射','')
  .replace('点亮三盏花灯','')
  .replace('本地版','v1.4 试玩')
  .replace('data-phase="loading"','data-phase="loading" data-drill')
  .replace('<div id="mission">','<div id="mission" hidden>');
await writeFile(new URL('index.html',out),html);
for(const path of ['prototype','assets','style.css','src']){
  await cp(new URL(path,root),new URL(path,out),{recursive:true});
}
console.log(out.pathname);
