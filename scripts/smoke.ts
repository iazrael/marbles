// Headless physics acceptance test for G001. Runs the real matter.js physics
// stack (no DOM) and asserts the P0 acceptance bars:
//   - 100 consecutive launches with no exception / NaN / escape
//   - >= 1000 collisions accumulated with no anomaly
//   - board.json is config-driven: changing pin rows changes the pin count
// Run: node scripts/smoke.ts  (Node 25 native type-stripping)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const { compileBoard } = await import('../src/game/compileBoard.ts');
const { PhysicsWorld } = await import('../src/physics/PhysicsWorld.ts');

type BoardConfig = ReturnType<typeof JSON.parse>;

function loadBoard(): BoardConfig {
  const raw = readFileSync(resolve(root, 'src/config/board.json'), 'utf8');
  return JSON.parse(raw);
}

function isFiniteNum(n: number): boolean {
  return Number.isFinite(n);
}

function runOneBoard(cfg: BoardConfig): {
  launches: number;
  collisions: number;
  drained: number;
  escapes: number;
  maxStepsPerLaunch: number;
} {
  const board = compileBoard(cfg);
  let drainedCount = 0;
  const world = new PhysicsWorld(board, {
    onDrain: () => {
      drainedCount += 1;
    },
  });

  const TARGET_LAUNCHES = 100;
  let collisions = 0;
  let escapes = 0;
  let maxSteps = 0;
  const STEP_MS = 1000 / 60;

  for (let i = 0; i < TARGET_LAUNCHES; i++) {
    world.resetBall();
    world.setCharge(1); // full power — maximises collisions
    world.release();
    let steps = 0;
    let phase = world.getPhase();
    while (phase !== 'drained' && steps < 1200) {
      world.update(STEP_MS);
      const ball = world.getBall();
      if (!isFiniteNum(ball.x) || !isFiniteNum(ball.y)) {
        throw new Error(`NaN ball position at launch ${i}, step ${steps}`);
      }
      // ball escaped the playfield sideways (should never happen)
      if (ball.x < -50 || ball.x > board.design.width + 50) {
        escapes += 1;
        break;
      }
      phase = world.getPhase();
      steps += 1;
    }
    maxSteps = Math.max(maxSteps, steps);
    const stats = world.readStats(60);
    collisions = stats.collisions;
  }

  return {
    launches: TARGET_LAUNCHES,
    collisions,
    drained: drainedCount,
    escapes,
    maxStepsPerLaunch: maxSteps,
  };
}

function main(): void {
  const cfg = loadBoard();
  console.log('board design:', cfg.design, 'pins(rows):', cfg.pins.grid.rows);

  const result = runOneBoard(cfg);
  console.log('G001 physics result:', result);

  const okLaunches = result.launches === 100;
  const okCollisions = result.collisions >= 1000;
  const okEscapes = result.escapes === 0;

  // Config-driven check: change pin rows and confirm the pin count changes.
  const variant = structuredClone(cfg);
  const originalPins = compileBoard(cfg).pins.length;
  variant.pins.grid.rows = (variant.pins.grid.rows as number) + 2;
  const variantPins = compileBoard(variant).pins.length;
  const okConfigDriven = variantPins !== originalPins;
  console.log(
    `config-driven: original pins=${originalPins}, +2 rows pins=${variantPins}`,
  );

  const passed =
    okLaunches && okCollisions && okEscapes && okConfigDriven && result.drained >= 100;

  console.log('---');
  console.log('100 launches stable :', okLaunches ? 'PASS' : 'FAIL');
  console.log('>=1000 collisions   :', okCollisions ? `PASS (${result.collisions})` : `FAIL (${result.collisions})`);
  console.log('no escapes          :', okEscapes ? 'PASS' : `FAIL (${result.escapes})`);
  console.log('drain loop fires    :', result.drained >= 100 ? `PASS (${result.drained})` : `FAIL (${result.drained})`);
  console.log('board.json-driven   :', okConfigDriven ? 'PASS' : 'FAIL');

  if (!passed) {
    console.error('SMOKE TEST FAILED');
    process.exit(1);
  }
  console.log('SMOKE TEST PASSED');
}

main();
