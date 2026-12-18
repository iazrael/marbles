// Select the matching loading plate before the heavier renderer downloads.
if(new URLSearchParams(location.search).get('classic')==='1'){
  document.body.setAttribute('data-classic-table','');
  if(document.body.hasAttribute('data-shifting-pillars')){
    document.title='野生球台 · 雨后温室';
    document.getElementById('stage').setAttribute('aria-label',document.title);
    document.getElementById('field').setAttribute('aria-label','温室弹珠台，左侧琥珀坡道，顶部三盏花灯');
    document.querySelector('#boot h1').textContent='雨后温室';
  }
}
import('./relay-play.js').catch(() => {
  const intro = document.querySelector('#boot .intro');
  intro.innerHTML = '<h1>球台未能载入</h1><button class="metal">重新载入</button>';
  intro.querySelector('button').onclick = () => location.reload();
});
