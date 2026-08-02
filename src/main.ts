/// <reference types="vite/client" />
import './styles/main.css';
import { Game, type HudState } from './game/Game';

const app = document.getElementById('app');
if (!app) throw new Error('#app root not found');

app.innerHTML = `
  <canvas class="game-canvas"></canvas>
  <header class="hud" aria-live="polite">
    <div class="hud-item">
      <span class="hud-label">分数</span>
      <span class="hud-value" id="score">0</span>
    </div>
    <div class="hud-item hud-balls">
      <span class="hud-label">剩余</span>
      <span class="hud-value" id="balls">0</span>
    </div>
  </header>
  <div class="controls">
    <button class="ctl" id="btn-debug" type="button" aria-label="切换调试信息">DEBUG</button>
    <button class="ctl" id="btn-mute" type="button" aria-label="切换音效">SOUND</button>
  </div>
  <div class="overlay" id="overlay" hidden>
    <div class="panel">
      <h1 class="panel-title">游戏结束</h1>
      <p class="panel-label">最终得分</p>
      <p class="panel-score" id="final-score">0</p>
      <button class="panel-btn" id="btn-restart" type="button">再来一局</button>
    </div>
  </div>
`;

const canvas = document.querySelector<HTMLCanvasElement>('.game-canvas')!;
const scoreEl = document.getElementById('score')!;
const ballsEl = document.getElementById('balls')!;
const overlay = document.getElementById('overlay')!;
const finalScoreEl = document.getElementById('final-score')!;
let lastScore = 0;

function renderHud(hud: HudState): void {
  if (hud.score !== lastScore) {
    lastScore = hud.score;
    scoreEl.textContent = String(hud.score);
    scoreEl.classList.remove('bump');
    // force reflow so the animation restarts on rapid consecutive gains
    void scoreEl.offsetWidth;
    scoreEl.classList.add('bump');
  }
  ballsEl.textContent = String(hud.balls);
  if (hud.status === 'gameover') {
    finalScoreEl.textContent = String(hud.score);
    overlay.hidden = false;
  } else {
    overlay.hidden = true;
  }
}

const game = new Game(canvas, {
  onHud: renderHud,
});

game.start();

document.getElementById('btn-debug')?.addEventListener('click', () => {
  game.toggleDebug();
});
document.getElementById('btn-mute')?.addEventListener('click', (e) => {
  const muted = game.toggleMute();
  const btn = e.currentTarget as HTMLButtonElement;
  btn.textContent = muted ? 'SOUND OFF' : 'SOUND';
  btn.setAttribute('aria-pressed', String(muted));
});
document.getElementById('btn-restart')?.addEventListener('click', () => {
  game.restart();
});

// Dev/test hook: exposes live stats for in-browser verification.
if (import.meta.env.DEV) {
  (window as unknown as { __game?: unknown }).__game = game;
}

// Prevent default touch gestures that would scroll/zoom the game. Stored so we
// can remove them on teardown (HMR / pagehide).
const preventTouch = (e: Event): void => e.preventDefault();
const touchEvents = ['touchmove', 'gesturestart'] as const;
for (const ev of touchEvents) {
  document.addEventListener(ev, preventTouch, { passive: false });
}

function teardown(): void {
  game.stop();
  for (const ev of touchEvents) {
    document.removeEventListener(ev, preventTouch);
  }
}

window.addEventListener('pagehide', teardown, { once: true });
if (import.meta.hot) {
  import.meta.hot.dispose(() => teardown());
}
