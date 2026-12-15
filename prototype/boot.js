const threeBall=document.querySelector('#stage').dataset.threeBall;
const query=new URLSearchParams(location.search);
// Keep old bookmarks for the former default (and its options) playable.
if(threeBall&&(query.get('v')==='1.3.0'||['classic','aim','observe'].some(key=>query.has(key)))){
  const legacy=new URL(threeBall,location.href);
  legacy.search=location.search;
  legacy.hash=location.hash;
  location.replace(legacy);
}else{
  import('./play.js').catch(error=>{
    console.error(error);
    const intro=document.querySelector('#boot .intro');
    intro.innerHTML='<h1>球台未能载入</h1><button class="metal">重新载入</button>';
    intro.querySelector('button').onclick=()=>location.reload();
  });
}
