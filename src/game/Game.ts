import boardConfig from '../config/board.json';
import { PlungerInput } from '../input/PlungerInput';
import { PhysicsWorld, type CollisionInfo } from '../physics/PhysicsWorld';
import { Renderer, type RenderState } from '../render/Renderer';
import { FxSystem } from '../render/FxSystem';
import { Sfx } from '../audio/Sfx';
import { compileBoard } from './compileBoard';
import type { BoardConfig, DebugStats, SlotRegion } from './types';

const FIXED_STEP = 1000 / 60; // deterministic physics
const MAX_FRAME = 100; // catch-up cap to avoid spiral of death
const DRAIN_SETTLE_MS = 650; // let the drained ball rest before reload

export type GameStatus = 'playing' | 'gameover';

export interface HudState {
  score: number;
  balls: number;
  status: GameStatus;
}

export interface ScoreEvent {
  slotIndex: number;
  value: number;
  effect?: 'extra-ball';
  x: number;
  y: number;
}

export interface GameCallbacks {
  onHud?: (hud: HudState) => void;
  /** Fired when the ball drains into a scored slot (for G003 juice). */
  onScore?: (event: ScoreEvent) => void;
}

/**
 * Top-level orchestrator. Owns the rAF loop, wires input → physics → render,
 * and runs the turn loop: launch → collide → drain → score → next ball (or
 * game over when the ball supply is exhausted).
 */
export class Game {
  private readonly board = compileBoard(boardConfig as unknown as BoardConfig);
  private readonly renderer: Renderer;
  private readonly physics: PhysicsWorld;
  private readonly input: PlungerInput;
  private readonly cb: GameCallbacks;
  private readonly fx = new FxSystem();
  private readonly sfx = new Sfx();

  private raf = 0;
  private rafResize = 0;
  private lastTime = 0;
  private acc = 0;
  private fpsEma = 60;
  private showDebug = false;
  private drainTimer: ReturnType<typeof setTimeout> | null = null;

  private status: GameStatus = 'playing';
  private ballsRemaining: number;
  private score = 0;

  constructor(canvas: HTMLCanvasElement, cb: GameCallbacks = {}) {
    this.cb = cb;
    this.ballsRemaining = this.board.game.startBalls;
    this.renderer = new Renderer(canvas, this.board, this.fx);
    this.physics = new PhysicsWorld(this.board, {
      onCollision: (info) => this.onCollision(info),
      onDrain: () => this.handleDrain(),
    });
    this.input = new PlungerInput({
      el: canvas,
      isGrabZone: (cx, cy) => this.isGrabZone(cx, cy),
      fullPullPixels: () =>
        this.board.launcher.maxPull * this.renderer.getMetrics().scale,
      onPull: (pull) => this.physics.setCharge(pull),
      onRelease: () => this.handleRelease(),
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKey);
    // Unlock audio on the first user gesture (mobile autoplay policy).
    const unlock = (): void => this.sfx.unlock();
    canvas.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    this.emitHud();
  }

  start(): void {
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    if (this.rafResize) cancelAnimationFrame(this.rafResize);
    if (this.drainTimer) clearTimeout(this.drainTimer);
    this.input.dispose();
    this.physics.dispose();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKey);
  }

  toggleDebug(): void {
    this.showDebug = !this.showDebug;
  }

  /** Toggle sound on/off. Returns the new muted state. */
  toggleMute(): boolean {
    this.sfx.setMuted(!this.sfx.muted);
    return this.sfx.muted;
  }

  /** Restart a fresh game from the title / game-over screen. */
  restart(): void {
    if (this.drainTimer) {
      clearTimeout(this.drainTimer);
      this.drainTimer = null;
    }
    this.score = 0;
    this.ballsRemaining = this.board.game.startBalls;
    this.status = 'playing';
    this.physics.resetBall();
    this.emitHud();
  }

  getHud(): HudState {
    // Count the in-flight ball so the HUD reads "balls still in play"
    // rather than "balls not yet launched".
    const inPlay = this.physics.getPhase() === 'flying' ? 1 : 0;
    return {
      score: this.score,
      balls: this.ballsRemaining + inPlay,
      status: this.status,
    };
  }

  /** Live stats for dev/test inspection. */
  debugStats(): DebugStats {
    return this.physics.readStats(this.fpsEma);
  }

  // --- Loop ---

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    let frame = now - this.lastTime;
    this.lastTime = now;
    if (frame > 0) {
      const inst = 1000 / frame;
      this.fpsEma = this.fpsEma * 0.92 + inst * 0.08;
    }
    if (frame > 200) frame = 200; // tab hidden — don't fast-forward

    this.acc += frame;
    let steps = 0;
    while (this.acc >= FIXED_STEP && steps < MAX_FRAME) {
      this.physics.update(FIXED_STEP);
      this.acc -= FIXED_STEP;
      steps += 1;
    }
    if (steps >= MAX_FRAME) this.acc = 0;

    this.fx.update(Math.min(frame, 50) / 1000);
    this.renderer.render(this.buildState());
  };

  private buildState(): RenderState {
    return {
      ball: this.physics.getBall(),
      plunger: this.physics.getPlunger(),
      phase: this.physics.getPhase(),
      stats: this.physics.readStats(this.fpsEma),
      showDebug: this.showDebug,
    };
  }

  // --- Turn loop: launch → drain → score → next / game over ---

  private handleRelease(): void {
    if (this.status !== 'playing') return;
    const ph = this.physics.getPhase();
    if (ph !== 'ready' && ph !== 'charging') return; // no ball loaded
    const power = this.physics.getLauncherPull();
    this.physics.release();
    this.ballsRemaining = Math.max(0, this.ballsRemaining - 1);
    this.sfx.launch(power);
    this.haptic(power > 0.5 ? 18 : 10);
    this.emitHud();
  }

  private onCollision(info: CollisionInfo): void {
    const isBumper = info.label === 'bumper';
    const isPin = info.label === 'pin';
    const color = isBumper ? '#ffd54a' : isPin ? '#ffe14d' : '#4ddfff';
    const size = isBumper ? 36 : isPin ? 22 : 16;
    this.fx.spawnFlash(info.x, info.y, size, color);
    this.fx.spawnBurst(info.x, info.y, color, isBumper ? 9 : isPin ? 5 : 3, info.intensity);
    this.sfx.bumper(info.intensity);
    if (info.intensity > 0.55 || isBumper) this.haptic(isBumper ? 14 : 8);
  }

  private handleDrain(): void {
    this.sfx.drain();
    // Score the slot the ball landed in.
    const ball = this.physics.getBall();
    const slot = this.findSlot(ball.x);
    if (slot) {
      if (slot.effect === 'extra-ball') {
        this.ballsRemaining += 1;
        this.fx.spawnFloat(slot.centerX, slot.topY - 10, '+1 球', '#5ad17a', 30);
        this.fx.spawnFlash(slot.centerX, slot.topY, 60, '#5ad17a');
        this.fx.spawnBurst(slot.centerX, slot.topY, '#5ad17a', 16, 1);
        this.sfx.extraBall();
        this.haptic(30);
        this.cb.onScore?.({
          slotIndex: slot.index,
          value: 0,
          effect: 'extra-ball',
          x: slot.centerX,
          y: slot.topY,
        });
      } else {
        this.score += slot.value;
        const col = slot.jackpot ? '#ffd54a' : '#fff3c9';
        this.fx.spawnFloat(slot.centerX, slot.topY - 10, `+${slot.value}`, col, slot.jackpot ? 38 : 28);
        this.fx.spawnFlash(slot.centerX, slot.topY, slot.jackpot ? 80 : 50, col);
        this.fx.spawnBurst(slot.centerX, slot.topY, col, slot.jackpot ? 22 : 12, 1);
        this.sfx.score();
        this.haptic(slot.jackpot ? 30 : 14);
        this.cb.onScore?.({
          slotIndex: slot.index,
          value: slot.value,
          x: slot.centerX,
          y: slot.topY,
        });
      }
      this.emitHud();
    }

    this.drainTimer = setTimeout(() => {
      this.drainTimer = null;
      if (this.status !== 'playing') return;
      if (this.ballsRemaining > 0) {
        this.physics.resetBall();
      } else {
        this.status = 'gameover';
        this.emitHud();
      }
    }, DRAIN_SETTLE_MS);
  }

  /** Vibrate on supported devices; no-op elsewhere (e.g. iOS Safari). */
  private haptic(ms: number): void {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* not supported */
    }
  }

  private findSlot(x: number): SlotRegion | null {
    for (const slot of this.board.slots) {
      if (Math.abs(x - slot.centerX) <= slot.width / 2) return slot;
    }
    return null;
  }

  private emitHud(): void {
    this.cb.onHud?.(this.getHud());
  }

  // --- Input helpers ---

  private isGrabZone(clientX: number, clientY: number): boolean {
    if (this.status !== 'playing') return false;
    const m = this.renderer.getMetrics();
    const dx = (clientX - m.offsetX) / m.scale;
    const dy = (clientY - m.offsetY) / m.scale;
    const { width: w, height: h } = this.board.design;
    // Generous bottom-right zone covering the chute + plunger (one-hand thumb).
    return dx > w * 0.5 && dy > h * 0.5;
  }

  private onResize = (): void => {
    // Coalesce bursty resize events into one rAF so dragging the window
    // doesn't blank the canvas dozens of times per second.
    if (this.rafResize) return;
    this.rafResize = requestAnimationFrame(() => {
      this.rafResize = 0;
      this.renderer.resize();
    });
  };

  private onKey = (e: KeyboardEvent): void => {
    if (e.code === 'KeyD' && !e.repeat) {
      this.toggleDebug();
    } else if (e.code === 'KeyR' && !e.repeat) {
      this.restart();
    }
  };
}
