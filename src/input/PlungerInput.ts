/**
 * Plunger input: 1:1 hold → drag down → release. Uses Pointer Events so mouse
 * and touch share one code path. Drag distance (CSS px, downward) maps linearly
 * to plunger pull in [0,1]. A keyboard fallback (hold Space) ramps pull over
 * time for desktop testing.
 *
 * Release is bound to pointerup/pointercancel only (NOT pointerleave — the
 * Pointer Events spec fires pointerleave even while the pointer is captured,
 * which would abort the drag the moment a finger crosses the canvas edge).
 */
export interface PlungerInputConfig {
  el: HTMLElement;
  /** Is the given client-space point inside the grab zone? */
  isGrabZone: (clientX: number, clientY: number) => boolean;
  /** CSS-pixel drag distance that equals a full (1.0) pull. */
  fullPullPixels: () => number;
  /** Pull changed during a drag. */
  onPull: (pull: number) => void;
  /** Drag released; hand off for launch. */
  onRelease: () => void;
}

const KEY_RAMP_MS = 850; // time to reach full pull with keyboard

export class PlungerInput {
  private readonly cfg: PlungerInputConfig;
  private dragging = false;
  private activePointerId: number | null = null;
  private startY = 0;
  private keyHeld = false;
  private keyDownAt = 0;
  private keyRaf = 0;

  constructor(cfg: PlungerInputConfig) {
    this.cfg = cfg;
    const el = cfg.el;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  dispose(): void {
    const el = this.cfg.el;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    cancelAnimationFrame(this.keyRaf);
  }

  private onDown = (e: PointerEvent): void => {
    if (this.activePointerId !== null) return; // one drag at a time (multi-touch)
    if (!this.cfg.isGrabZone(e.clientX, e.clientY)) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.dragging = true;
    this.activePointerId = e.pointerId;
    this.startY = e.clientY;
    try {
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      /* capture optional */
    }
    e.preventDefault();
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    const dy = e.clientY - this.startY; // down = positive
    const pull = clamp(dy / this.cfg.fullPullPixels(), 0, 1);
    this.cfg.onPull(pull);
    e.preventDefault();
  };

  private onUp = (e: PointerEvent): void => {
    if (!this.dragging || e.pointerId !== this.activePointerId) return;
    this.dragging = false;
    this.activePointerId = null;
    this.cfg.onRelease();
    if (e.cancelable) e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code !== 'Space' || e.repeat) return;
    this.keyHeld = true;
    this.keyDownAt = performance.now();
    this.keyLoop();
    e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code !== 'Space') return;
    if (!this.keyHeld) return;
    this.keyHeld = false;
    cancelAnimationFrame(this.keyRaf);
    this.cfg.onRelease();
  };

  private keyLoop = (): void => {
    if (!this.keyHeld) return;
    const elapsed = performance.now() - this.keyDownAt;
    const pull = clamp(elapsed / KEY_RAMP_MS, 0, 1);
    this.cfg.onPull(pull);
    this.keyRaf = requestAnimationFrame(this.keyLoop);
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
