import type {
  BoardConfig,
  CompiledBoard,
  Pin,
  SegmentWall,
  SlotRegion,
  WallRect,
} from './types';

/**
 * Turn the declarative board.json into explicit physics + render geometry.
 * Nothing about the layout is hardcoded here — every coordinate derives from
 * config, so editing board.json visibly changes the table (an acceptance bar).
 */
export function compileBoard(cfg: BoardConfig): CompiledBoard {
  const { width: W, height: H } = cfg.design;
  const t = cfg.border.thickness;
  const innerRight = W - t;
  const innerBottom = H - t;

  // --- Outer border walls (axis-aligned, centered) ---
  const walls: Array<WallRect | SegmentWall> = [
    { kind: 'wall', x: W / 2, y: t / 2, w: W, h: t, angle: 0 }, // top
    { kind: 'wall', x: W / 2, y: H - t / 2, w: W, h: t, angle: 0 }, // bottom
    { kind: 'wall', x: t / 2, y: H / 2, w: t, h: H, angle: 0 }, // left
    { kind: 'wall', x: W - t / 2, y: H / 2, w: t, h: H, angle: 0 }, // right
  ];

  // --- Launch chute (right side) ---
  const chuteW = cfg.chute.width;
  const chuteLeftX = innerRight - chuteW;
  const chuteRightX = innerRight;
  const chuteCenterX = (chuteLeftX + chuteRightX) / 2;

  // Short chute left wall: only the bottom (charging) zone. Above leftWallTopY
  // the field is open, so the ball — launched with a slight leftward velocity —
  // arcs up and into the pin field with no fragile redirect collision.
  walls.push({
    kind: 'wall',
    x: chuteLeftX,
    y: (cfg.chute.leftWallTopY + innerBottom) / 2,
    w: 10,
    h: innerBottom - cfg.chute.leftWallTopY,
    angle: 0,
  });

  // Diverter: angled lip atop the short wall that funnels any descending ball
  // LEFT into the slots (keeps balls from getting stuck on the plunger).
  walls.push({
    kind: 'segment',
    x1: cfg.chute.diverter.x1,
    y1: cfg.chute.diverter.y1,
    x2: cfg.chute.diverter.x2,
    y2: cfg.chute.diverter.y2,
    thickness: cfg.chute.diverter.thickness,
  });

  // --- Pins (grid with optional row stagger) ---
  const pins = generatePins(cfg, chuteLeftX);

  // --- Reward slots along the bottom (dividers + regions) ---
  const { dividers, regions } = generateSlots(cfg);
  for (const d of dividers) walls.push(d);

  // --- Launcher state ---
  const launcher = {
    x: chuteCenterX,
    restY: cfg.launcher.restY,
    width: cfg.launcher.width,
    height: cfg.launcher.height,
    maxPull: cfg.launcher.maxPull,
    launchAngleDeg: cfg.launcher.launchAngleDeg,
    minLaunchSpeed: cfg.launcher.minLaunchSpeed,
    maxLaunchSpeed: cfg.launcher.maxLaunchSpeed,
    pull: 0,
  };

  return {
    design: { width: W, height: H },
    physics: cfg.physics,
    border: { thickness: t },
    walls,
    pins,
    slots: regions,
    chuteChannel: {
      leftX: chuteLeftX,
      rightX: chuteRightX,
      topY: cfg.chute.leftWallTopY,
      bottomY: innerBottom,
    },
    launcher,
    game: cfg.game,
  };
}

function generatePins(cfg: BoardConfig, chuteLeftX: number): Pin[] {
  const spec = cfg.pins;
  const r = spec.radius;
  const out: Pin[] = [];

  if (spec.mode === 'explicit' && spec.items) {
    for (let i = 0; i < spec.items.length; i++) {
      const it = spec.items[i];
      out.push({ id: `pin-${i}`, x: it.x, y: it.y, r: it.r ?? r });
    }
    return out;
  }

  const g = spec.grid;
  if (!g) return out;
  for (let row = 0; row < g.rows; row++) {
    const offsetX = g.stagger && row % 2 === 1 ? g.spacingX / 2 : 0;
    for (let col = 0; col < g.cols; col++) {
      const x = g.originX + offsetX + col * g.spacingX;
      const y = g.originY + row * g.spacingY;
      // Keep pins clear of the border and the chute.
      if (x - r < cfg.border.thickness + 6) continue;
      if (x + r > chuteLeftX - 10) continue;
      out.push({ id: `pin-${row}-${col}`, x, y, r });
    }
  }
  return out;
}

function generateSlots(
  cfg: BoardConfig,
): { dividers: WallRect[]; regions: SlotRegion[] } {
  const s = cfg.slots;
  const count = s.cells.length;
  const span = s.rightX - s.leftX;
  const slotW = span / count;
  const dividers: WallRect[] = [];
  const regions: SlotRegion[] = [];

  for (let i = 1; i < count; i++) {
    const x = s.leftX + i * slotW;
    dividers.push({
      kind: 'wall',
      x,
      y: (s.topY + s.bottomY) / 2,
      w: s.dividerThickness,
      h: s.bottomY - s.topY,
      angle: 0,
    });
  }
  for (let i = 0; i < count; i++) {
    const cell = s.cells[i];
    regions.push({
      index: i,
      centerX: s.leftX + (i + 0.5) * slotW,
      topY: s.topY,
      bottomY: s.bottomY,
      width: slotW,
      value: cell.value ?? 0,
      effect: cell.effect,
      jackpot: cell.jackpot,
    });
  }
  return { dividers, regions };
}
