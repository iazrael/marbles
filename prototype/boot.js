import('./play.js').catch(error=>{
  console.error(error);
  const intro=document.querySelector('#boot .intro');
  intro.innerHTML='<h1>球台未能载入</h1><button class="metal">重新载入</button>';
  intro.querySelector('button').onclick=()=>location.reload();
});
