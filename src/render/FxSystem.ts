/**
 * Transient visual effects: particle bursts, pin-flash glows, and floating
 * score text. All coordinates are in design space. The Game spawns effects on
 * collisions / score events; the Renderer calls draw() each frame after the
 * ball. Additive blending gives the neon "juice" look.
 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Flash {
  x: number;
  y: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  max: number;
  text: string;
  color: string;
  size: number;
}

const MAX_PARTICLES = 240;

export class FxSystem {
  private readonly particles: Particle[] = [];
  private readonly flashes: Flash[] = [];
  private readonly floats: FloatText[] = [];

  spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    intensity: number,
  ): void {
    const n = Math.round(count * (0.5 + intensity));
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= MAX_PARTICLES) break;
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * (3 + intensity * 3);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1,
        life: 0,
        max: 0.4 + Math.random() * 0.35,
        size: 1.5 + Math.random() * 2,
        color,
      });
    }
  }

  spawnFlash(x: number, y: number, size: number, color: string): void {
    this.flashes.push({ x, y, life: 0, max: 0.18, size, color });
  }

  spawnFloat(x: number, y: number, text: string, color: string, size = 26): void {
    this.floats.push({
      x,
      y,
      vy: -1.4,
      life: 0,
      max: 0.9,
      text,
      color,
      size,
    });
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 6 * dt; // gravity
      p.x += p.vx;
      p.y += p.vy;
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life += dt;
      if (f.life >= f.max) this.flashes.splice(i, 1);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const ft = this.floats[i];
      ft.life += dt;
      if (ft.life >= ft.max) {
        this.floats.splice(i, 1);
        continue;
      }
      ft.y += ft.vy;
      ft.vy *= 0.96;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Pin flashes
    for (const f of this.flashes) {
      const t = 1 - f.life / f.max;
      const r = f.size * (1 + (1 - t) * 1.5);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, withAlpha(f.color, 0.9 * t));
      g.addColorStop(1, withAlpha(f.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of this.particles) {
      const t = 1 - p.life / p.max;
      ctx.fillStyle = withAlpha(p.color, t);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating text (normal blending, crisp)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floats) {
      const t = 1 - ft.life / ft.max;
      const ease = t < 0.2 ? t / 0.2 : 1;
      ctx.globalAlpha = t;
      ctx.font = `800 ${ft.size * ease}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 12;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}

function withAlpha(hex: string, a: number): string {
  // Accepts #rrggbb; returns rgba().
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
