import type { CompiledBoard, DebugStats, GamePhase } from '../game/types';
import type { FxSystem } from './FxSystem';

export interface RenderState {
  ball: { x: number; y: number; r: number; angle: number; vx: number; vy: number };
  plunger: { x: number; y: number; w: number; h: number; pull: number };
  phase: GamePhase;
  stats: DebugStats;
  showDebug: boolean;
}

interface Palette {
  bg0: string;
  bg1: string;
  surface: string;
  surfaceEdge: string;
  wallLight: string;
  wallDark: string;
  slotBase: string;
  amber: string;
  gold: string;
  magenta: string;
  text: string;
  textDim: string;
}

const PALETTE: Palette = {
  bg0: '#070912',
  bg1: '#121733',
  surface: '#161b38',
  surfaceEdge: '#232a52',
  wallLight: '#3a4170',
  wallDark: '#171b30',
  slotBase: '#10142b',
  amber: '#ffb347',
  gold: '#ffd166',
  magenta: '#ff5d8f',
  text: '#f4f6ff',
  textDim: '#8891bf',
};

/**
 * Custom Canvas2D renderer. Reads body positions from the physics world and
 * draws an intentional, premium-looking table. Pins and the ball are cached as
 * high-res sprites so the per-frame cost is just drawImage calls — that is what
 * keeps mobile at 60fps.
 */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly board: CompiledBoard;
  private readonly fx: FxSystem | null;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  private readonly pinSprite: HTMLCanvasElement;
  private readonly ballSprite: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, board: CompiledBoard, fx: FxSystem | null = null) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.board = board;
    this.fx = fx;
    this.pinSprite = this.makePinSprite();
    this.ballSprite = this.makeBallSprite(board.physics.ballRadius);
    this.resize();
  }

  /** Current design→screen transform, for input hit-testing. */
  getMetrics(): { scale: number; offsetX: number; offsetY: number } {
    return { scale: this.scale, offsetX: this.offsetX, offsetY: this.offsetY };
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.dpr = dpr;
    this.cssW = w;
    this.cssH = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const { width, height } = this.board.design;
    this.scale = Math.min(w / width, h / height);
    this.offsetX = (w - width * this.scale) / 2;
    this.offsetY = (h - height * this.scale) / 2;
  }

  render(state: RenderState): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.drawBackdrop(ctx);

    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    this.drawTable(ctx);
    this.drawSlots(ctx);
    this.drawWalls(ctx);
    this.drawChute(ctx);
    this.drawPins(ctx);
    this.drawPlunger(ctx, state);
    this.drawBall(ctx, state);
    this.drawPowerGuide(ctx, state);
    this.fx?.draw(ctx);

    ctx.restore();

    if (state.showDebug) this.drawDebug(ctx, state.stats);
  }

  // --- Backdrop (screen space, CSS px) ---

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const g = ctx.createLinearGradient(0, 0, 0, this.cssH);
    g.addColorStop(0, PALETTE.bg1);
    g.addColorStop(1, PALETTE.bg0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
  }

  // --- Table surface (design space) ---

  private drawTable(ctx: CanvasRenderingContext2D): void {
    const { width, height } = this.board.design;
    const r = 28;
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, 8, 8, width - 16, height - 16, r);
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, PALETTE.surface);
    grad.addColorStop(1, '#10142a');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.surfaceEdge;
    ctx.stroke();
    // soft inner vignette for depth
    const vg = ctx.createRadialGradient(
      width / 2,
      height / 2,
      height * 0.2,
      width / 2,
      height / 2,
      height * 0.75,
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = vg;
    ctx.fill();
    ctx.restore();
  }

  private drawSlots(ctx: CanvasRenderingContext2D): void {
    for (const slot of this.board.slots) {
      const isExtra = slot.effect === 'extra-ball';
      const isJack = !!slot.jackpot;
      ctx.save();
      ctx.beginPath();
      roundRect(
        ctx,
        slot.centerX - slot.width / 2 + 3,
        slot.topY,
        slot.width - 6,
        slot.bottomY - slot.topY,
        6,
      );
      ctx.fillStyle = isJack
        ? 'rgba(255,209,102,0.12)'
        : isExtra
          ? 'rgba(90,209,122,0.10)'
          : PALETTE.slotBase;
      ctx.fill();
      if (isJack) {
        ctx.strokeStyle = 'rgba(255,209,102,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (isExtra) {
        ctx.strokeStyle = 'rgba(90,209,122,0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const accent = isJack ? PALETTE.gold : isExtra ? '#5ad17a' : PALETTE.textDim;
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cy = (slot.topY + slot.bottomY) / 2;
      if (isExtra) {
        ctx.font = `700 22px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillText('+1', slot.centerX, cy - 11);
        ctx.font = `700 13px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillText('BALL', slot.centerX, cy + 11);
      } else {
        ctx.font = `${isJack ? 700 : 600} ${isJack ? 30 : 26}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillText(`+${slot.value}`, slot.centerX, cy);
      }
      ctx.restore();
    }
  }

  private drawWalls(ctx: CanvasRenderingContext2D): void {
    for (const w of this.board.walls) {
      if (w.kind === 'wall') {
        this.metalRect(ctx, w.x, w.y, w.w, w.h, w.angle);
      } else {
        const cx = (w.x1 + w.x2) / 2;
        const cy = (w.y1 + w.y2) / 2;
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
        this.metalRect(ctx, cx, cy, len, w.thickness, angle);
      }
    }
  }

  private metalRect(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    w: number,
    h: number,
    angle: number,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, PALETTE.wallLight);
    g.addColorStop(0.5, '#2a3060');
    g.addColorStop(1, PALETTE.wallDark);
    ctx.fillStyle = g;
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(h, w) * 0.3);
    ctx.fill();
    // top highlight line
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -h / 2 + 1.5);
    ctx.lineTo(w / 2 - 4, -h / 2 + 1.5);
    ctx.stroke();
    ctx.restore();
  }

  private drawChute(ctx: CanvasRenderingContext2D): void {
    const c = this.board.chuteChannel;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(c.leftX, c.topY - 30, c.rightX - c.leftX, c.bottomY - c.topY + 30);
    // neon left edge
    ctx.strokeStyle = 'rgba(120,140,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.leftX, c.topY);
    ctx.lineTo(c.leftX, c.bottomY);
    ctx.stroke();
    ctx.restore();
  }

  private drawPins(ctx: CanvasRenderingContext2D, ): void {
    const sprite = this.pinSprite;
    const half = sprite.width / 2;
    for (const pin of this.board.pins) {
      ctx.drawImage(sprite, pin.x - half, pin.y - half);
    }
  }

  private drawBall(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const sprite = this.ballSprite;
    const half = sprite.width / 2;
    const { vx, vy } = state.ball;
    const speed = Math.hypot(vx, vy);
    ctx.save();
    ctx.translate(state.ball.x, state.ball.y);
    // Squash & stretch: elongate along the velocity vector when fast.
    if (speed > 2) {
      const heading = Math.atan2(vy, vx);
      const stretch = 1 + Math.min(speed / 40, 0.28);
      const squash = 1 / stretch;
      ctx.rotate(heading);
      ctx.scale(stretch, squash);
      ctx.rotate(state.ball.angle - heading);
    } else {
      ctx.rotate(state.ball.angle);
    }
    ctx.drawImage(sprite, -half, -half);
    ctx.restore();
  }

  private drawPlunger(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { x, y, w, h } = state.plunger;
    ctx.save();
    // rod
    ctx.fillStyle = '#3a4170';
    ctx.fillRect(x - w / 4, y, w / 2, this.board.design.height - y);
    // knob
    const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    g.addColorStop(0, '#ff8a4c');
    g.addColorStop(0.5, PALETTE.amber);
    g.addColorStop(1, '#c85f1a');
    ctx.fillStyle = g;
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 6);
    ctx.fill();
    ctx.restore();
  }

  private drawPowerGuide(ctx: CanvasRenderingContext2D, state: RenderState): void {
    if (state.phase !== 'charging' || state.plunger.pull <= 0.01) return;
    const l = this.board.launcher;
    const pull = state.plunger.pull;
    const barX = l.x - 56;
    const barTop = l.restY - l.maxPull;
    const barH = l.maxPull;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, barX - 8, barTop, 12, barH, 6);
    ctx.fill();
    const fillH = barH * pull;
    const col =
      pull > 0.66 ? PALETTE.magenta : pull > 0.33 ? PALETTE.amber : '#5ad17a';
    ctx.fillStyle = col;
    roundRect(ctx, barX - 8, barTop + barH - fillH, 12, fillH, 6);
    ctx.fill();
    ctx.restore();
  }

  private drawDebug(ctx: CanvasRenderingContext2D, stats: DebugStats): void {
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.textBaseline = 'top';
    const lines = [
      `FPS ${stats.fps.toFixed(0)}`,
      `bodies ${stats.bodyCount}`,
      `ball v ${stats.ballSpeed.toFixed(1)}`,
      `collisions ${stats.collisions}`,
      `launches ${stats.launches}`,
    ];
    let y = 10;
    for (const line of lines) {
      const w = ctx.measureText(line).width + 14;
      ctx.fillStyle = 'rgba(7,9,18,0.6)';
      ctx.fillRect(8, y, w, 20);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(line, 15, y + 3);
      y += 24;
    }
    ctx.restore();
  }

  // --- Sprite factories (rendered once, high-res) ---

  private makePinSprite(): HTMLCanvasElement {
    const r = this.board.pins[0]?.r ?? 11;
    const pad = 6;
    const ss = 2; // supersample
    const size = (r + pad) * 2 * ss;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.scale(ss, ss);
    const cx = r + pad;
    const cy = r + pad;
    // glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r + pad);
    glow.addColorStop(0, 'rgba(255,209,102,0.35)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
    ctx.fill();
    // body
    const body = ctx.createRadialGradient(
      cx - r * 0.35,
      cy - r * 0.4,
      r * 0.1,
      cx,
      cy,
      r,
    );
    body.addColorStop(0, '#fff3c9');
    body.addColorStop(0.45, PALETTE.gold);
    body.addColorStop(1, '#a9751a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    return c;
  }

  private makeBallSprite(ballR: number): HTMLCanvasElement {
    const r = ballR;
    const pad = 6;
    const ss = 2;
    const size = (r + pad) * 2 * ss;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.scale(ss, ss);
    const cx = r + pad;
    const cy = r + pad;
    // shadow halo
    const halo = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r + pad);
    halo.addColorStop(0, 'rgba(255,179,71,0.30)');
    halo.addColorStop(1, 'rgba(255,179,71,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
    ctx.fill();
    // chrome-amber sphere
    const body = ctx.createRadialGradient(
      cx - r * 0.4,
      cy - r * 0.45,
      r * 0.1,
      cx + r * 0.2,
      cy + r * 0.2,
      r * 1.1,
    );
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.35, '#ffd9a0');
    body.addColorStop(0.7, PALETTE.amber);
    body.addColorStop(1, '#7a3d10');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // spec highlight
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.4, cy - r * 0.45, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // equator stripe so rotation is visible
    ctx.strokeStyle = 'rgba(122,61,16,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.85, r * 0.25, 0, 0, Math.PI * 2);
    ctx.stroke();
    return c;
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
