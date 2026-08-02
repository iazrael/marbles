/**
 * Synthesized sound effects via the Web Audio API — zero audio assets, instant
 * load, mobile-safe. The AudioContext is created lazily on the first user
 * gesture (browsers block autoplay otherwise) and resumed if suspended.
 * Every oscillator disconnects itself on `ended` so transient nodes never
 * accumulate in the audio graph.
 */
interface BlipOpts {
  freq: number;
  freqEnd?: number;
  start: number;
  dur: number;
  attack?: number;
  vol: number;
  type: OscillatorType;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;
  private lastBumper = 0;

  /** Call from a user gesture (pointerdown/keydown) so audio can start. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  private get now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Launch whoosh: quick upward sweep. */
  launch(power: number): void {
    const { ctx, master } = this.gate();
    if (!ctx || !master) return;
    const t = this.now;
    this.blip(ctx, master, {
      freq: 180 + power * 120,
      freqEnd: 520 + power * 360,
      start: t,
      dur: 0.2,
      attack: 0.02,
      vol: 0.5,
      type: 'sawtooth',
    });
  }

  /** Pin / bumper hit: short blip, pitch tracks intensity. */
  bumper(intensity: number): void {
    const { ctx, master } = this.gate();
    if (!ctx || !master) return;
    const t = this.now;
    if (t - this.lastBumper < 0.025) return; // throttle flurries
    this.lastBumper = t;
    const base = 420 + Math.min(intensity, 1) * 520;
    this.blip(ctx, master, {
      freq: base,
      freqEnd: base * 0.6,
      start: t,
      dur: 0.08,
      attack: 0.005,
      vol: 0.12 + Math.min(intensity, 1) * 0.22,
      type: 'triangle',
    });
  }

  /** Score chime: bright two-note arpeggio. */
  score(): void {
    const { ctx, master } = this.gate();
    if (!ctx || !master) return;
    const t = this.now;
    this.blip(ctx, master, { freq: 880, start: t, dur: 0.12, vol: 0.22, type: 'sine' });
    this.blip(ctx, master, { freq: 1320, start: t + 0.08, dur: 0.18, vol: 0.2, type: 'sine' });
  }

  /** Extra-ball sparkle: ascending triad. */
  extraBall(): void {
    const { ctx, master } = this.gate();
    if (!ctx || !master) return;
    const t = this.now;
    this.blip(ctx, master, { freq: 660, start: t, dur: 0.1, vol: 0.2, type: 'triangle' });
    this.blip(ctx, master, { freq: 990, start: t + 0.07, dur: 0.1, vol: 0.2, type: 'triangle' });
    this.blip(ctx, master, { freq: 1320, start: t + 0.14, dur: 0.22, vol: 0.22, type: 'triangle' });
  }

  /** Drain thud: low downward sweep. */
  drain(): void {
    const { ctx, master } = this.gate();
    if (!ctx || !master) return;
    const t = this.now;
    this.blip(ctx, master, {
      freq: 240,
      freqEnd: 70,
      start: t,
      dur: 0.3,
      attack: 0.02,
      vol: 0.4,
      type: 'sine',
    });
  }

  private blip(ctx: AudioContext, master: GainNode, o: BlipOpts): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const attack = o.attack ?? 0.01;
    osc.type = o.type;
    osc.frequency.setValueAtTime(o.freq, o.start);
    if (o.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(o.freqEnd, o.start + o.dur);
    }
    g.gain.setValueAtTime(0.0001, o.start);
    g.gain.exponentialRampToValueAtTime(o.vol, o.start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, o.start + o.dur);
    osc.connect(g).connect(master);
    osc.start(o.start);
    osc.stop(o.start + o.dur + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        g.disconnect();
      } catch {
        /* already disconnected */
      }
    };
  }

  private gate(): { ctx: AudioContext | null; master: GainNode | null } {
    if (this.muted || !this.ctx || !this.master) {
      return { ctx: null, master: null };
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return { ctx: this.ctx, master: this.master };
  }
}
