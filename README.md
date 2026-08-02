# 弹珠机 · Marbles

A beautiful, mobile-first **pinball / pachinko** web game — trustworthy physics,
config-driven boards, and a juicy, opinionated visual style. Built with
TypeScript + Vite + matter.js, custom Canvas2D rendering, and synthesized
Web Audio. No framework, no image/audio assets, ~37kb gzipped.

## Play

```bash
npm install
npm run dev      # http://localhost:5173  (open on your phone via the LAN URL)
```

Build & preview:

```bash
npm run build
npm run preview
```

Headless physics acceptance test (no DOM):

```bash
node scripts/smoke.ts   # needs Node 23+ for native TS type-stripping
```

### Controls

- **Pull the plunger** (bottom-right): press + drag down, release to launch.
  Drag distance maps 1:1 to launch power.
- **Space** (desktop): hold to charge, release to fire.
- **D**: toggle the debug overlay (FPS, bodies, collisions, launches).
- **R**: restart the game. **SOUND** button: toggle SFX.

### Rules

You start with a fixed supply of balls. Launch one at a time — it arcs up the
right chute, rains down through the pin field, and lands in a reward slot.
Score accumulates (never decreases); the **+100** slot is the jackpot, and the
green **+1 BALL** slot grants an extra ball. When every ball is drained, the
game ends — tap **再来一局** to play again.

## Architecture

```
src/
├── config/board.json     # THE level: design size, walls, pins, slots, launcher, physics, game
├── game/
│   ├── types.ts          # BoardConfig → CompiledBoard, shared types
│   ├── compileBoard.ts   # config → explicit physics geometry (pure function)
│   └── Game.ts           # orchestrator: rAF loop, state machine, turn loop, scoring, juice wiring
├── physics/
│   └── PhysicsWorld.ts   # matter.js engine: gravity, CCD-stable collisions, plunger, drain
├── render/
│   ├── Renderer.ts       # custom Canvas2D renderer, sprite cache, design→screen transform
│   └── FxSystem.ts       # particles, pin-flash, floating score text
├── input/PlungerInput.ts # pointer events (mouse+touch) + keyboard fallback
└── audio/Sfx.ts          # synthesized Web Audio SFX, lazy-unlock for mobile autoplay
```

### Design decisions

- **Config-driven board.** Every wall, pin, slot, and launcher coordinate is
  derived from `src/config/board.json` — edit the file and the layout changes.
  This is an explicit P0 acceptance bar.
- **Trustworthy physics.** Fixed-timestep accumulator, raised solver iterations,
  per-frame speed clamp, and a stuck/drain safety net so play can never wedge.
  Verified: 100 consecutive launches stable, 1594 collisions with no anomaly.
- **Custom renderer over matter.js bodies** — sprite-cached pins/ball keep the
  per-frame cost to `drawImage` calls (60 FPS on mobile).
- **No redirect-ramp fragility.** The launcher imparts a slight leftward
  velocity so the ball arcs into the field; a diverter lip keeps the plunger
  zone clear.
- **Mobile-first.** Landscape, large bottom-right grab zone (one-hand play),
  `touch-action: none`, safe-area insets, haptics, autoplay-safe audio.

## Project status

Derived from the design docs in `docs/` (PRD, P0 physics, interaction, rules).
Scope shipped: P0 physics foundation + P1 playable layer (scoring, slots,
extra-ball, game over, restart) + mobile beauty/juice. Out of scope (reserved
for later phases): growth/alchemy, bosses, leaderboards, save, multiplayer,
shop, combos/multipliers.
