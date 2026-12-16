// Select the matching loading plate before the heavier renderer downloads.
if(new URLSearchParams(location.search).get('classic')==='1')
  document.body.setAttribute('data-classic-table','');
import('./main.js').catch(() => {
  const intro = document.querySelector('#boot .intro');
  intro.innerHTML = '<h1>球台未能载入</h1><button class="metal">重新载入</button>';
  intro.querySelector('button').onclick = () => location.reload();
});
