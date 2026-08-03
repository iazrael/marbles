import type { CompiledBoard, DebugStats, GamePhase, Pin } from '../game/types';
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
  bg2: string;
  field0: string;
  field1: string;
  neonPink: string;
  neonCyan: string;
  neonPurple: string;
  neonGold: string;
  neonGreen: string;
  slotBase: string;
  text: string;
  textDim: string;
}

/** Vibrant arcade / pachinko-carnival palette. The whole point is to look
 *  like a real lit-up marble machine, not a muted corporate dashboard. */
const PALETTE: Palette = {
  bg0: '#160a2e',
  bg1: '#3a0f5c',
  bg2: '#5c1454',
  field0: '#241047',
  field1: '#140827',
  neonPink: '#ff4d9d',
  neonCyan: '#4ddfff',
  neonPurple: '#b06bff',
  neonGold: '#ffd54a',
  neonGreen: '#5dff8f',
  slotBase: '#1c0e3a',
  text: '#fff7ff',
  textDim: '#b9a9e8',
};

const BRASS = '#e6b34a';
const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const SS = 2; // sprite supersample factor for crisp edges

/**
 * Custom Canvas2D renderer. Reads body positions from the physics world and
 * draws a vibrant, lit-up pachinko cabinet with authentic machine anatomy:
 * a dense field of brass nail heads, gold pop-bumper studs, a glowing center
 * mechanism (役物), thin brass deflector plates, and catch pockets.
 *
 * Everything static (cabinet frame, light-bulb ring, header, slot pockets,
 * chute) is baked once into a single high-res sprite — per-frame cost is a
 * handful of drawImage calls plus the few animated glows. That is what keeps
 * mobile at 60fps.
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

  private readonly cabinetSprite: HTMLCanvasElement;
  private readonly ballSprite: HTMLCanvasElement;
  private readonly studSprite: HTMLCanvasElement;
  private readonly nailSprites: Map<string, HTMLCanvasElement> = new Map();
  private readonly bulbs: ReadonlyArray<{ x: number; y: number }>;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, board: CompiledBoard, fx: FxSystem | null = null) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.board = board;
    this.fx = fx;

    this.bulbs = this.computeBulbs();
    this.cabinetSprite = this.makeCabinetSprite();
    this.studSprite = this.makeStudSprite();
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
    this.time = performance.now() / 1000;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.drawBackdrop(ctx);

    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);
    ctx.scale(this.scale, this.scale);

    const { width, height } = this.board.design;
    ctx.drawImage(this.cabinetSprite, 0, 0, width, height);

    this.drawWalls(ctx);
    this.drawPins(ctx);
    this.drawPlunger(ctx, state);
    this.drawBall(ctx, state);
    this.drawPowerGuide(ctx, state);
    this.drawSlotEffects(ctx);
    this.drawBulbChase(ctx);
    this.fx?.draw(ctx);

    ctx.restore();

    if (state.showDebug) this.drawDebug(ctx, state.stats);
  }

  // --- Backdrop (screen space, CSS px) — animated aurora around the cabinet ---

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const w = this.cssW;
    const h = this.cssH;
    const t = this.time;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, PALETTE.bg1);
    g.addColorStop(0.55, PALETTE.bg2);
    g.addColorStop(1, PALETTE.bg0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.aurora(ctx, w * 0.3 + Math.sin(t * 0.3) * 40, h * 0.25 + Math.cos(t * 0.27) * 60, h * 0.5, 'rgba(176,107,255,0.22)');
    this.aurora(ctx, w * 0.75 + Math.cos(t * 0.23) * 50, h * 0.5 + Math.sin(t * 0.31) * 50, h * 0.45, 'rgba(255,77,157,0.18)');
    this.aurora(ctx, w * 0.5 + Math.sin(t * 0.18) * 60, h * 0.82 + Math.cos(t * 0.21) * 40, h * 0.4, 'rgba(77,223,255,0.14)');
    ctx.restore();
  }

  private aurora(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Cabinet sprite (everything static, baked once at design resolution) ---

  private makeCabinetSprite(): HTMLCanvasElement {
    const { width: W, height: H } = this.board.design;
    const c = document.createElement('canvas');
    c.width = W * SS;
    c.height = H * SS;
    const ctx = c.getContext('2d')!;
    ctx.scale(SS, SS);

    this.bakePlayfield(ctx);
    this.bakeSlots(ctx);
    this.bakeChute(ctx);
    this.bakeHeader(ctx);
    this.bakeFrame(ctx);

    return c;
  }

  private bakePlayfield(ctx: CanvasRenderingContext2D): void {
    const { width: W, height: H } = this.board.design;
    const t = this.board.border.thickness;
    ctx.save();
    roundRect(ctx, t, t, W - 2 * t, H - 2 * t, 24);
    const fg = ctx.createLinearGradient(0, t, 0, H - t);
    fg.addColorStop(0, PALETTE.field0);
    fg.addColorStop(1, PALETTE.field1);
    ctx.fillStyle = fg;
    ctx.fill();
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fill();
    ctx.restore();
  }

  private bakeSlots(ctx: CanvasRenderingContext2D): void {
    for (const slot of this.board.slots) {
      const isExtra = slot.effect === 'extra-ball';
      const isJack = !!slot.jackpot;
      const x = slot.centerX - slot.width / 2 + 3;
      const y = slot.topY;
      const w = slot.width - 6;
      const h = slot.bottomY - slot.topY;
      ctx.save();
      roundRect(ctx, x, y, w, h, 8);
      // pocket fill with depth (darker at the deep bottom)
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      if (isJack) {
        g.addColorStop(0, 'rgba(255,213,74,0.18)');
        g.addColorStop(1, 'rgba(40,20,8,0.65)');
      } else if (isExtra) {
        g.addColorStop(0, 'rgba(93,255,143,0.16)');
        g.addColorStop(1, 'rgba(8,30,16,0.65)');
      } else {
        g.addColorStop(0, PALETTE.slotBase);
        g.addColorStop(1, 'rgba(8,4,20,0.85)');
      }
      ctx.fillStyle = g;
      ctx.fill();
      // rim
      ctx.lineWidth = 2;
      ctx.strokeStyle = isJack
        ? withAlpha(PALETTE.neonGold, 0.6)
        : isExtra
          ? withAlpha(PALETTE.neonGreen, 0.5)
          : withAlpha(BRASS, 0.45);
      ctx.stroke();
      // brass catcher lip along the top opening
      ctx.strokeStyle = 'rgba(255,233,168,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 1);
      ctx.lineTo(x + w - 4, y + 1);
      ctx.stroke();

      const cy = y + h / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (isExtra) {
        ctx.font = `800 22px ${SANS}`;
        ctx.fillStyle = PALETTE.neonGreen;
        ctx.fillText('+1', slot.centerX, cy - 11);
        ctx.font = `700 12px ${SANS}`;
        ctx.fillText('BALL', slot.centerX, cy + 12);
      } else {
        ctx.font = `${isJack ? 800 : 700} ${isJack ? 32 : 26}px ${SANS}`;
        ctx.fillStyle = isJack ? PALETTE.neonGold : PALETTE.text;
        if (isJack) {
          ctx.shadowColor = PALETTE.neonGold;
          ctx.shadowBlur = 10;
        }
        ctx.fillText(`+${slot.value}`, slot.centerX, cy);
      }
      ctx.restore();
    }
  }

  private bakeChute(ctx: CanvasRenderingContext2D): void {
    const c = this.board.chuteChannel;
    ctx.save();
    const g = ctx.createLinearGradient(c.leftX, 0, c.rightX, 0);
    g.addColorStop(0, 'rgba(77,223,255,0.05)');
    g.addColorStop(1, 'rgba(176,107,255,0.20)');
    ctx.fillStyle = g;
    ctx.fillRect(c.leftX, c.topY - 20, c.rightX - c.leftX, c.bottomY - c.topY + 20);
    ctx.strokeStyle = withAlpha(PALETTE.neonCyan, 0.5);
    ctx.lineWidth = 2;
    ctx.shadowColor = PALETTE.neonCyan;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(c.leftX, c.topY);
    ctx.lineTo(c.leftX, c.bottomY);
    ctx.stroke();
    ctx.restore();
  }

  /** Glowing header strip across the top of the playfield — the machine's
   *  backglass housing. The HTML HUD floats over it as the live scoreboard. */
  private bakeHeader(ctx: CanvasRenderingContext2D): void {
    const { width: W } = this.board.design;
    const x = 52;
    const y = 38;
    const w = W - 104;
    const h = 66;
    ctx.save();
    ctx.shadowColor = PALETTE.neonPink;
    ctx.shadowBlur = 18;
    roundRect(ctx, x, y, w, h, 18);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(96,32,128,0.92)');
    g.addColorStop(1, 'rgba(40,12,70,0.92)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2;
    const sg = ctx.createLinearGradient(x, 0, x + w, 0);
    sg.addColorStop(0, PALETTE.neonPink);
    sg.addColorStop(0.5, PALETTE.neonGold);
    sg.addColorStop(1, PALETTE.neonCyan);
    ctx.strokeStyle = sg;
    ctx.stroke();
    ctx.fillStyle = withAlpha(PALETTE.neonGold, 0.95);
    ctx.font = `600 18px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', x + 20, y + h / 2);
    ctx.fillText('★', x + w - 20, y + h / 2);
    ctx.restore();
  }

  private bakeFrame(ctx: CanvasRenderingContext2D): void {
    const { width: W, height: H } = this.board.design;
    const t = this.board.border.thickness;
    ctx.save();
    // neon band stroke around the whole cabinet
    roundRect(ctx, 5, 5, W - 10, H - 10, 30);
    ctx.lineWidth = t;
    const sg = ctx.createLinearGradient(0, 0, W, H);
    sg.addColorStop(0, PALETTE.neonPink);
    sg.addColorStop(0.5, PALETTE.neonPurple);
    sg.addColorStop(1, PALETTE.neonCyan);
    ctx.strokeStyle = sg;
    ctx.stroke();
    // steady light-bulb ring (the pachinko signature)
    for (const b of this.bulbs) {
      this.drawBulb(ctx, b.x, b.y, PALETTE.neonGold, 1);
    }
    ctx.restore();
  }

  private computeBulbs(): Array<{ x: number; y: number }> {
    const { width: W, height: H } = this.board.design;
    const t = this.board.border.thickness;
    const m = t * 0.5; // center of the border band
    const pts: Array<{ x: number; y: number }> = [];
    const step = 54;
    for (let x = m; x <= W - m + 1; x += step) {
      pts.push({ x, y: m });
      pts.push({ x, y: H - m });
    }
    for (let y = m + step; y < H - m - step + 1; y += step) {
      pts.push({ x: m, y });
      pts.push({ x: W - m, y });
    }
    return pts;
  }

  private drawBulb(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, intensity: number): void {
    const r = 7;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    g.addColorStop(0, withAlpha(color, 0.9 * intensity));
    g.addColorStop(0.4, withAlpha(color, 0.4 * intensity));
    g.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Deflectors: thin brass plates (the 挡板). Border is hidden by frame ---

  private drawWalls(ctx: CanvasRenderingContext2D): void {
    const { width: W, height: H } = this.board.design;
    for (const w of this.board.walls) {
      if (w.kind === 'wall') {
        if (w.w >= W - 2 || w.h >= H - 2) continue; // skip full-span borders
        this.brassPlate(ctx, w.x, w.y, w.w, w.h, w.angle);
      } else {
        const cx = (w.x1 + w.x2) / 2;
        const cy = (w.y1 + w.y2) / 2;
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
        this.brassPlate(ctx, cx, cy, len, w.thickness, angle);
      }
    }
  }

  private brassPlate(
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
    // flat brass sheet: bright sheen near the top, falling off to a darker base
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#fff2c8');
    g.addColorStop(0.3, '#f2c466');
    g.addColorStop(0.7, BRASS);
    g.addColorStop(1, '#946016');
    ctx.fillStyle = g;
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(h, w) * 0.22);
    ctx.fill();
    // sharp top edge sheen (reads as flat sheet metal, not a rounded bar)
    ctx.strokeStyle = 'rgba(255,250,220,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 2, -h / 2 + 1);
    ctx.lineTo(w / 2 - 2, -h / 2 + 1);
    ctx.stroke();
    // screws at both ends of the long axis, only when chunky enough
    if (Math.min(w, h) >= 11) {
      const longVert = h >= w;
      const half = (longVert ? h : w) / 2 - Math.max(4, Math.min(w, h) * 0.5);
      ctx.fillStyle = '#3a2406';
      for (const s of [-half, half]) {
        ctx.beginPath();
        if (longVert) ctx.arc(0, s, 2.4, 0, Math.PI * 2);
        else ctx.arc(s, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        // slot in the screw head
        ctx.strokeStyle = 'rgba(255,240,200,0.5)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        if (longVert) {
          ctx.moveTo(-1.6, s);
          ctx.lineTo(1.6, s);
        } else {
          ctx.moveTo(s, -1.6);
          ctx.lineTo(s, 1.6);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // --- Pins: brass nail heads, gold pop-bumper studs, glowing center hub ---

  private drawPins(ctx: CanvasRenderingContext2D): void {
    const t = this.time;
    for (const pin of this.board.pins) {
      if (pin.kind === 'center') {
        this.drawCenterHub(ctx, pin, t);
        continue;
      }
      if (pin.kind === 'stud') {
        const half = pin.r + 7;
        ctx.drawImage(this.studSprite, pin.x - half, pin.y - half, half * 2, half * 2);
        continue;
      }
      const color = pin.kind === 'accent' && pin.color ? pin.color : BRASS;
      const sprite = this.nailSpriteFor(color);
      const half = pin.r + 5;
      ctx.drawImage(sprite, pin.x - half, pin.y - half, half * 2, half * 2);
    }
  }

  private nailSpriteFor(color: string): HTMLCanvasElement {
    let s = this.nailSprites.get(color);
    if (!s) {
      s = this.makeNailSprite(color);
      this.nailSprites.set(color, s);
    }
    return s;
  }

  private drawCenterHub(ctx: CanvasRenderingContext2D, pin: Pin, t: number): void {
    const { x, y } = pin;
    const r = pin.r;
    // pulsing outer glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 1.6);
    glow.addColorStop(0, `rgba(255,77,157,${0.22 + 0.16 * pulse})`);
    glow.addColorStop(1, 'rgba(255,77,157,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // brass housing ring
    const ring = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
    ring.addColorStop(0, '#ffe9a8');
    ring.addColorStop(0.55, BRASS);
    ring.addColorStop(1, '#6e4310');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // inner dark face
    const face = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 0.8);
    face.addColorStop(0, '#3a0f5c');
    face.addColorStop(1, '#140827');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    // rotating 8-point star
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.6);
    ctx.fillStyle = withAlpha(PALETTE.neonGold, 0.92);
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? r * 0.6 : r * 0.24;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // center jewel
    const jewel = ctx.createRadialGradient(x - r * 0.06, y - r * 0.06, 0, x, y, r * 0.24);
    jewel.addColorStop(0, '#ffffff');
    jewel.addColorStop(0.5, PALETTE.neonPink);
    jewel.addColorStop(1, '#7a1240');
    ctx.fillStyle = jewel;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBall(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const sprite = this.ballSprite;
    const r = this.board.physics.ballRadius;
    const pad = 8;
    const draw = (r + pad) * 2;
    const { vx, vy } = state.ball;
    const speed = Math.hypot(vx, vy);
    ctx.save();
    ctx.translate(state.ball.x, state.ball.y);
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
    ctx.drawImage(sprite, -draw / 2, -draw / 2, draw, draw);
    ctx.restore();
  }

  private drawPlunger(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { x, y, w, h } = state.plunger;
    const baseY = this.board.design.height;
    ctx.save();
    // coiled spring beneath the knob
    ctx.strokeStyle = '#9fb0ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const top = y + h / 2;
    const span = baseY - top;
    const coils = 7;
    ctx.moveTo(x, top);
    for (let i = 1; i <= coils; i++) {
      const yy = top + (i / coils) * span;
      const xx = x + (i % 2 === 0 ? -w / 3 : w / 3);
      ctx.lineTo(xx, yy);
    }
    ctx.lineTo(x, baseY);
    ctx.stroke();
    // rod
    ctx.fillStyle = '#3a3f7a';
    ctx.fillRect(x - w / 5, y, w * 0.4, baseY - y);
    // neon knob
    const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    g.addColorStop(0, '#ffb347');
    g.addColorStop(0.5, PALETTE.neonGold);
    g.addColorStop(1, '#ff7a1f');
    ctx.fillStyle = g;
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 7);
    ctx.fill();
    ctx.strokeStyle = withAlpha('#ffffff', 0.45);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawPowerGuide(ctx: CanvasRenderingContext2D, state: RenderState): void {
    if (state.phase !== 'charging' || state.plunger.pull <= 0.01) return;
    const l = this.board.launcher;
    const pull = state.plunger.pull;
    const barX = l.x - 50;
    const barTop = l.restY - l.maxPull;
    const barH = l.maxPull;
    ctx.save();
    roundRect(ctx, barX - 7, barTop, 14, barH, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const segs = 10;
    const fillH = barH * pull;
    for (let i = 0; i < segs; i++) {
      const segTop = barTop + barH - ((i + 1) / segs) * barH;
      if (segTop < barTop + barH - fillH) break;
      const f = i / segs;
      const col = f > 0.66 ? PALETTE.neonPink : f > 0.33 ? PALETTE.neonGold : PALETTE.neonGreen;
      ctx.fillStyle = withAlpha(col, 0.85);
      ctx.fillRect(barX - 6, segTop + 1.5, 12, barH / segs - 3);
    }
    ctx.restore();
  }

  /** Animated jackpot rainbow pulse + extra-ball gentle glow. */
  private drawSlotEffects(ctx: CanvasRenderingContext2D): void {
    const t = this.time;
    for (const slot of this.board.slots) {
      const cx = slot.centerX;
      const cy = (slot.topY + slot.bottomY) / 2;
      if (slot.jackpot) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        const r = slot.width * 0.75;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const hue = (t * 60) % 360;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `hsla(${hue}, 100%, 65%, ${0.26 + 0.16 * pulse})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (slot.effect === 'extra-ball') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
        const r = slot.width * 0.6;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, withAlpha(PALETTE.neonGreen, 0.12 + 0.1 * pulse));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** Three colored "chasers" running around the bulb ring for liveliness. */
  private drawBulbChase(ctx: CanvasRenderingContext2D): void {
    const n = this.bulbs.length;
    if (n === 0) return;
    const t = this.time;
    const colors = [PALETTE.neonPink, PALETTE.neonCyan, PALETTE.neonGold];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < colors.length; k++) {
      const lead = Math.floor((t * 6 + (k * n) / colors.length) % n);
      for (let j = 0; j < 4; j++) {
        const idx = (lead - j + n) % n;
        const b = this.bulbs[idx];
        const inten = 1 - j / 4;
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 16);
        g.addColorStop(0, withAlpha(colors[k], 0.6 * inten));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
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

  private makeNailSprite(color: string): HTMLCanvasElement {
    const r = 10;
    const pad = 5;
    const size = (r + pad) * 2 * SS;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.scale(SS, SS);
    const cx = r + pad;
    const cy = r + pad;
    // subtle glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r + pad);
    glow.addColorStop(0, withAlpha(color, 0.35));
    glow.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
    ctx.fill();
    // brass dome head
    const body = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    body.addColorStop(0, '#fff7df');
    body.addColorStop(0.4, color);
    body.addColorStop(1, shade(color, -0.4));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // dark rim
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    ctx.stroke();
    // specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.4, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    return c;
  }

  private makeStudSprite(): HTMLCanvasElement {
    const r = 22;
    const pad = 7;
    const size = (r + pad) * 2 * SS;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.scale(SS, SS);
    const cx = r + pad;
    const cy = r + pad;
    // glow
    const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r + pad);
    glow.addColorStop(0, 'rgba(255,213,74,0.4)');
    glow.addColorStop(1, 'rgba(255,213,74,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
    ctx.fill();
    // outer brass skirt ring
    const ring = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.4, cx, cy, r);
    ring.addColorStop(0, '#ffe9a8');
    ring.addColorStop(0.5, BRASS);
    ring.addColorStop(1, '#7a4d12');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // dark rubber ring between skirt and cap
    ctx.strokeStyle = '#2a1a06';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();
    // gold cap
    const cap = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r * 0.66);
    cap.addColorStop(0, '#fff6cf');
    cap.addColorStop(0.5, PALETTE.neonGold);
    cap.addColorStop(1, '#c98a16');
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    // cap highlight
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.25, cy - r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    return c;
  }

  private makeBallSprite(ballR: number): HTMLCanvasElement {
    const r = ballR;
    const pad = 8;
    const size = (r + pad) * 2 * SS;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.scale(SS, SS);
    const cx = r + pad;
    const cy = r + pad;
    // cyan glow halo
    const halo = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r + pad);
    halo.addColorStop(0, 'rgba(77,223,255,0.4)');
    halo.addColorStop(1, 'rgba(77,223,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r + pad, 0, Math.PI * 2);
    ctx.fill();
    // chrome-cyan glass sphere
    const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx + r * 0.2, cy + r * 0.2, r * 1.1);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.3, '#cfefff');
    body.addColorStop(0.65, '#4dd2ff');
    body.addColorStop(1, '#1b3a6b');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // gold equator stripe so rotation is visible
    ctx.strokeStyle = 'rgba(255,213,74,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    // specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.4, cy - r * 0.45, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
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

/** Accepts #rrggbb; returns rgba(). */
function withAlpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/** Mix a hex color toward white (amt > 0) or black (amt < 0). */
function shade(hex: string, amt: number): string {
  const h = hex.replace('#', '');
  let r = parseInt(h.slice(0, 2), 16);
  let g = parseInt(h.slice(2, 4), 16);
  let b = parseInt(h.slice(4, 6), 16);
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
