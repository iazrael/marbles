// One-launch trajectory trace, to tune the launch geometry. Prints ball
// position + phase every N steps so we can see where the ball actually goes.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const { compileBoard } = await import('../src/game/compileBoard.ts');
const { PhysicsWorld } = await import('../src/physics/PhysicsWorld.ts');

const cfg = JSON.parse(readFileSync(resolve(root, 'src/config/board.json'), 'utf8'));
const board = compileBoard(cfg);
console.log(
  `chute leftX=${board.chuteChannel.leftX} rightX=${board.chuteChannel.rightX} gateY=${board.chuteChannel.topY}`,
);
console.log(`drainY=${board.chuteChannel.bottomY - 18}`);
console.log(`slots topY=${board.slots[0].topY} bottomY=${board.slots[0].bottomY}`);
console.log(`launch restY=${board.launcher.restY} ballStart=(x=${board.launcher.x})`);

const world = new PhysicsWorld(board);
world.resetBall();
world.setCharge(1);
world.release();

const STEP = 1000 / 60;
let lastPhase = '';
for (let i = 0; i < 400; i++) {
  world.update(STEP);
  const b = world.getBall();
  const ph = world.getPhase();
  const stats = world.readStats(60);
  if (i % 8 === 0 || ph !== lastPhase) {
    console.log(
      `step ${String(i).padStart(3)}  x=${b.x.toFixed(0).padStart(5)}  y=${b.y.toFixed(0).padStart(5)}  v=${stats.ballSpeed.toFixed(1).padStart(5)}  col=${stats.collisions}  phase=${ph}`,
    );
    lastPhase = ph;
  }
  if (ph === 'drained') {
    console.log(`DRAINED at step ${i}, y=${b.y.toFixed(0)}, collisions=${stats.collisions}`);
    break;
  }
}
const stats = world.readStats(60);
console.log('final collisions:', stats.collisions);
