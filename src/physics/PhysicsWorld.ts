import Matter from 'matter-js';
import type { CompiledBoard, DebugStats, GamePhase } from '../game/types';

const {
  Engine,
  Bodies,
  Body,
  Composite,
  Events,
  Vector,
} = Matter;

type PairHandler = (e: { pairs: Matter.Pair[] }) => void;

export interface CollisionInfo {
  label: string;
  x: number;
  y: number;
  /** 0..1 impact strength (for sfx volume / particle count). */
  intensity: number;
}

export interface PhysicsCallbacks {
  onCollision?: (info: CollisionInfo) => void;
  onDrain?: () => void;
}

/**
 * Owns the matter.js engine and all bodies. Provides a small, intentional API
 * for the game loop: charge the plunger, launch, read state, step.
 *
 * Stability choices (P0 "trustworthy physics" requirement):
 *  - positionIterations / velocityIterations raised to 8 (from default 6).
 *  - Ball speed is clamped every frame to maxBallSpeed to prevent tunneling.
 *  - Launch imparts a slight leftward velocity so the ball arcs into the field
 *    (no fragile redirect collision to glitch on).
 *  - While charging/ready the ball is seated deterministically on the plunger
 *    (no drift, no jitter) — the launch applies an explicit velocity.
 */
export class PhysicsWorld {
  readonly engine: Matter.Engine;
  private readonly board: CompiledBoard;
  private readonly ball: Matter.Body;
  private readonly plunger: Matter.Body;
  private readonly cb: PhysicsCallbacks;

  private phase: GamePhase = 'ready';
  private pull = 0;
  private collisions = 0;
  private launches = 0;
  private slowFrames = 0;
  private readonly drainY: number;
  private readonly maxSpeed: number;
  private onCollisionStart!: PairHandler;
  private onCollisionActive!: PairHandler;
  private disposed = false;

  constructor(board: CompiledBoard, cb: PhysicsCallbacks = {}) {
    this.board = board;
    this.cb = cb;

    const p = board.physics;
    this.maxSpeed = p.maxBallSpeed;

    this.engine = Engine.create();
    this.engine.gravity.x = p.gravity.x;
    this.engine.gravity.y = p.gravity.y;
    this.engine.positionIterations = p.positionIterations;
    this.engine.velocityIterations = p.velocityIterations;
    this.engine.constraintIterations = 4;

    this.buildStaticBodies();

    // Plunger (kinematic — we move it manually; collisions still apply).
    const l = board.launcher;
    this.plunger = Bodies.rectangle(l.x, l.restY, l.width, l.height, {
      isStatic: true,
      restitution: 0.1,
      friction: 0.2,
      label: 'plunger',
    });
    Composite.add(this.engine.world, [this.plunger]);

    // The ball.
    const seat = this.seatPosition();
    this.ball = Bodies.circle(seat.x, seat.y, p.ballRadius, {
      restitution: p.ballRestitution,
      friction: p.ballFriction,
      frictionAir: p.ballAirFriction,
      density: p.ballDensity,
      label: 'ball',
    });
    Composite.add(this.engine.world, [this.ball]);

    // A ball that descends into a reward slot has ended its turn (per the
    // rules: ball enters a slot → end of round). Drain once it is clearly
    // inside a slot cell, regardless of remaining speed.
    const slotTop = board.slots[0]?.topY ?? board.design.height * 0.82;
    const slotBottom = board.slots[0]?.bottomY ?? board.design.height * 0.96;
    this.drainY = slotTop + (slotBottom - slotTop) * 0.5;

    this.wireCollisions();
    this.seatBall();
  }

  // --- Public API ---

  getPhase(): GamePhase {
    return this.phase;
  }

  /** Pull the plunger. pull in [0,1]. 0 = rest, 1 = fully drawn. No-op in flight. */
  setCharge(pull: number): void {
    if (this.phase !== 'ready' && this.phase !== 'charging') return;
    const clamped = Math.max(0, Math.min(1, pull));
    this.pull = clamped;
    this.phase = clamped > 0 ? 'charging' : 'ready';
    this.positionPlunger(clamped);
    this.seatBall();
  }

  /** Release the plunger and launch the ball. No-op if not charging. */
  release(): void {
    if (this.phase !== 'charging') {
      // Even from ready with zero pull, allow a soft launch.
      if (this.phase !== 'ready') return;
    }
    const l = this.board.launcher;
    const power = this.pull;
    const speed =
      l.minLaunchSpeed + (l.maxLaunchSpeed - l.minLaunchSpeed) * power;
    // Launch up-and-left at launchAngleDeg from vertical so the ball arcs over
    // the short chute wall and into the pin field.
    const rad = (l.launchAngleDeg * Math.PI) / 180;
    Body.setVelocity(this.ball, { x: -Math.sin(rad) * speed, y: -Math.cos(rad) * speed });
    this.phase = 'flying';
    this.pull = 0;
    this.positionPlunger(0);
    this.launches += 1;
  }

  /** Reset the ball onto the plunger (after a drain, or P0 infinite relaunch). */
  resetBall(): void {
    this.seatBall();
    Body.setVelocity(this.ball, { x: 0, y: 0 });
    Body.setAngularVelocity(this.ball, 0);
    this.pull = 0;
    this.positionPlunger(0);
    this.phase = 'ready';
    this.slowFrames = 0;
  }

  getBall(): { x: number; y: number; r: number; angle: number; vx: number; vy: number } {
    return {
      x: this.ball.position.x,
      y: this.ball.position.y,
      r: this.board.physics.ballRadius,
      angle: this.ball.angle,
      vx: this.ball.velocity.x,
      vy: this.ball.velocity.y,
    };
  }

  getPlunger(): { x: number; y: number; w: number; h: number; pull: number } {
    return {
      x: this.plunger.position.x,
      y: this.plunger.position.y,
      w: this.board.launcher.width,
      h: this.board.launcher.height,
      pull: this.pull,
    };
  }

  getLauncherPull(): number {
    return this.pull;
  }

  readStats(fps: number): DebugStats {
    const speed = Vector.magnitude(this.ball.velocity);
    return {
      fps,
      bodyCount: Composite.allBodies(this.engine.world).length,
      ballSpeed: speed,
      collisions: this.collisions,
      launches: this.launches,
    };
  }

  /** Advance the simulation by delta ms (clamped internally). */
  update(deltaMs: number): void {
    const delta = Math.min(deltaMs, 24); // clamp big frame gaps -> stability
    Engine.update(this.engine, delta);

    if (this.phase === 'flying') {
      this.clampSpeed();
      this.checkDrain(delta);
    }
  }

  // --- Internals ---

  private buildStaticBodies(): void {
    const p = this.board.physics;
    const bodies: Matter.Body[] = [];
    for (const w of this.board.walls) {
      if (w.kind === 'wall') {
        bodies.push(
          Bodies.rectangle(w.x, w.y, w.w, w.h, {
            isStatic: true,
            restitution: w.h > w.w ? 0.2 : p.wallRestitution, // dividers less bouncy
            friction: 0.1,
            label: 'wall',
            angle: w.angle,
          }),
        );
      } else {
        const cx = (w.x1 + w.x2) / 2;
        const cy = (w.y1 + w.y2) / 2;
        const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
        const angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
        bodies.push(
          Bodies.rectangle(cx, cy, len, w.thickness, {
            isStatic: true,
            restitution: p.wallRestitution,
            friction: 0.1,
            label: 'wall',
            angle,
          }),
        );
      }
    }
    for (const pin of this.board.pins) {
      const isBumper = pin.kind === 'stud' || pin.kind === 'center';
      bodies.push(
        Bodies.circle(pin.x, pin.y, pin.r, {
          isStatic: true,
          restitution: isBumper
            ? Math.max(this.board.physics.pinRestitution, 0.78)
            : this.board.physics.pinRestitution,
          friction: 0.05,
          label: isBumper ? 'bumper' : 'pin',
        }),
      );
    }
    Composite.add(this.engine.world, bodies);
  }

  private wireCollisions(): void {
    this.onCollisionStart = (e) => this.handlePairs(e.pairs, true);
    this.onCollisionActive = (e) => this.handlePairs(e.pairs, false);
    Events.on(this.engine, 'collisionStart', this.onCollisionStart);
    Events.on(this.engine, 'collisionActive', this.onCollisionActive);
  }

  /** Tear down the engine + listeners. Safe to call once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    Events.off(this.engine, 'collisionStart', this.onCollisionStart);
    Events.off(this.engine, 'collisionActive', this.onCollisionActive);
    Composite.clear(this.engine.world, false, true);
    Engine.clear(this.engine);
  }

  private handlePairs(pairs: Matter.Pair[], isFirstContact: boolean): void {
    for (const pair of pairs) {
      const { bodyA, bodyB } = pair;
      if (bodyA.id !== this.ball.id && bodyB.id !== this.ball.id) continue;

      // Count distinct contacts only (collisionStart), not every active frame.
      if (isFirstContact) {
        const other = bodyA.id === this.ball.id ? bodyB : bodyA;
        if (other.label !== 'plunger') {
          this.collisions += 1;
          const speed = Vector.magnitude(this.ball.velocity);
          const intensity = Math.min(1, speed / 18);
          this.cb.onCollision?.({
            label: other.label,
            x: other.position.x,
            y: other.position.y,
            intensity,
          });
        }
      }
    }
  }

  private clampSpeed(): void {
    const v = this.ball.velocity;
    const s = Math.hypot(v.x, v.y);
    if (s > this.maxSpeed) {
      const k = this.maxSpeed / s;
      Body.setVelocity(this.ball, { x: v.x * k, y: v.y * k });
    }
  }

  private checkDrain(_delta: number): void {
    const b = this.ball.position;
    const speed = Vector.magnitude(this.ball.velocity);

    // Ball descended into a slot cell → end of turn.
    if (b.y > this.drainY) {
      this.drain();
      return;
    }
    // Anti-stuck: a slow ball resting in the chute bottom (on the plunger).
    const inChuteBottom =
      b.x > this.board.chuteChannel.leftX - 6 && b.y > this.board.launcher.restY - 60;
    if (speed < 1.5 && inChuteBottom) {
      this.drain();
      return;
    }
    // Stuck timer: a ball that has been nearly motionless anywhere for ~2.5s
    // (e.g. wedged between pins) is drained so play can never wedge.
    if (speed < 0.9) {
      this.slowFrames += 1;
      if (this.slowFrames > 150) {
        this.drain();
        return;
      }
    } else {
      this.slowFrames = 0;
    }
    // Safety: if the ball ever escapes below the floor, force a drain.
    if (b.y > this.board.design.height + 40) {
      this.drain();
    }
  }

  private drain(): void {
    this.phase = 'drained';
    this.slowFrames = 0;
    this.cb.onDrain?.();
  }

  private seatPosition(): { x: number; y: number } {
    const l = this.board.launcher;
    const r = this.board.physics.ballRadius;
    return { x: l.x, y: l.restY - l.height / 2 - r };
  }

  private seatBall(): void {
    const s = this.seatPosition();
    Body.setPosition(this.ball, s);
    Body.setVelocity(this.ball, { x: 0, y: 0 });
  }

  private positionPlunger(pull: number): void {
    const l = this.board.launcher;
    Body.setPosition(this.plunger, { x: l.x, y: l.restY + pull * l.maxPull });
  }
}
