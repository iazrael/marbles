# Ultragoal Brief — 弹珠机 Mobile Web Game

## Source
Derived from `docs/PRD_v1.0_实体弹珠机.md`, `docs/P0_第零阶段需求文档.md`,
`docs/游戏交互设计_v1.0.md`, `docs/游戏规则文档_v1.0.md`.

## User Objective (1 line)
把「Web 实体弹珠机复刻项目」做成**精美、好玩、手机优先**的 Web 游戏版本。

## Tech Decision
- **TypeScript + Vite** — type safety, fast dev/build, tiny bundle, trivial deploy.
- **matter.js** — battle-tested 2D rigid-body physics; the standard for pinball/plinko;
  satisfies P0's "trustworthy physics" requirement (stable CCD, gravity, friction, restitution).
- **Custom Canvas renderer** layered over matter.js bodies — physics reads positions,
  renderer draws a *beautiful*, intentional table. This is what makes it 精美 (not the
  default matter.js debug renderer).
- **Web Audio API** synthesized SFX — zero asset dependencies, instant load, mobile-safe.
- No framework (vanilla TS modules) — keeps bundle < 150kb landing budget.

## Scope (build P0 foundation + P1 playable layer = a real, beautiful, fun mobile game)
- Trustworthy physics: gravity, friction, energy loss, stable continuous collisions,
  no tunneling/jitter. Launcher with 1:1 hold→drag→release plunger + continuous power.
- Config-driven scene via `board.json` (walls, pins, reward slots, launcher, drain).
- Gameplay: fixed ball count, reward slots (+10/+20/+50/+100/Extra Ball), score,
  turn loop, Game Over, restart.
- Mobile-first beauty: intentional palette/typography/depth, pin flash, particles,
  ball squash, floating +N text, slot highlight, haptics, synthesized audio.
- Landscape-first responsive layout, large touch targets, safe-area insets.
- Performance: 60 FPS target (30 FPS floor on low-end mobile).

## Acceptance (from docs)
- 100 consecutive launches stable; 1000 collisions no anomaly.
- Editing `board.json` changes layout (no hardcoding).
- Multi-device, multi-breakpoint runs correctly (320/375/768/1024/1440).
- Definition of Done: player can play a complete, beautiful, fun round with physics
  that feel close to a real pinball machine.

## Quality Gate (final, mandatory)
ai-slop-cleaner → verification (acceptance + perf + breakpoints) → code-review + security-review.
All must be clean/APPROVE before the final story is marked complete.

## Out of scope (reserved, do not build)
炼金、成长、Boss、排行榜、存档、联机、商店、连击/倍率/特殊弹珠/Buff (rule doc §8).
