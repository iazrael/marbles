// Shared types for the pinball game. The raw BoardConfig comes straight from
// board.json (generation params); compileBoard turns it into a CompiledBoard
// with explicit geometry that the physics + render layers consume.

export interface Vec2 {
  x: number;
  y: number;
}

export type PinKind = 'nail' | 'accent' | 'stud' | 'center';

export interface PinSpec {
  mode: 'grid' | 'explicit';
  radius: number;
  restitution: number;
  grid?: {
    originX: number;
    originY: number;
    rows: number;
    cols: number;
    spacingX: number;
    spacingY: number;
    stagger: boolean;
  };
  items?: Array<{ x: number; y: number; r?: number }>;
  /** Large round brass bumpers (保险杠) — visually distinct, extra bouncy. */
  studRadius?: number;
  studRestitution?: number;
  studs?: Array<{ x: number; y: number; r?: number }>;
  /** Center mechanism (役物) — the focal hub the ball bounces off. */
  center?: { x: number; y: number; r: number };
}

export interface SlotCell {
  value?: number;
  effect?: 'extra-ball';
  jackpot?: boolean;
}

export interface SlotSpec {
  mode: 'row';
  topY: number;
  bottomY: number;
  leftX: number;
  rightX: number;
  dividerThickness: number;
  cells: SlotCell[];
}

export interface BoardConfig {
  design: { width: number; height: number };
  meta: { name: string; orientation: string };
  physics: {
    gravity: Vec2;
    ballRadius: number;
    ballDensity: number;
    ballFriction: number;
    ballRestitution: number;
    ballAirFriction: number;
    maxBallSpeed: number;
    wallRestitution: number;
    pinRestitution: number;
    positionIterations: number;
    velocityIterations: number;
  };
  border: { thickness: number };
  chute: {
    width: number;
    leftWallTopY: number;
    diverter: { x1: number; y1: number; x2: number; y2: number; thickness: number };
  };
  pins: PinSpec;
  slots: SlotSpec;
  game: { startBalls: number };
  launcher: {
    width: number;
    height: number;
    restY: number;
    maxPull: number;
    launchAngleDeg: number;
    minLaunchSpeed: number;
    maxLaunchSpeed: number;
  };
}

export interface WallRect {
  kind: 'wall';
  x: number; // center
  y: number; // center
  w: number;
  h: number;
  angle: number; // radians, 0 for axis-aligned
}

export interface SegmentWall {
  kind: 'segment';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface Pin {
  id: string;
  x: number;
  y: number;
  r: number;
  kind: PinKind;
  /** Hex color override (used by 'accent' nails). */
  color?: string;
}

export interface SlotRegion {
  index: number;
  centerX: number;
  topY: number;
  bottomY: number;
  width: number;
  value: number;
  effect?: 'extra-ball';
  jackpot?: boolean;
}

export interface LauncherState {
  x: number;
  restY: number;
  width: number;
  height: number;
  maxPull: number;
  launchAngleDeg: number;
  minLaunchSpeed: number;
  maxLaunchSpeed: number;
  /** 0 = rest, 1 = fully pulled */
  pull: number;
}

export interface CompiledBoard {
  design: { width: number; height: number };
  physics: BoardConfig['physics'];
  border: { thickness: number };
  walls: Array<WallRect | SegmentWall>;
  pins: Pin[];
  slots: SlotRegion[];
  chuteChannel: { leftX: number; rightX: number; topY: number; bottomY: number };
  launcher: LauncherState;
  game: { startBalls: number };
}

export type GamePhase = 'ready' | 'charging' | 'flying' | 'drained';

export interface DebugStats {
  fps: number;
  bodyCount: number;
  ballSpeed: number;
  collisions: number;
  launches: number;
}
