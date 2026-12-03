# T10 — Bricks: drawing and specials
Status: done
Wave: 2 · Depends on: T02 T04 · Blocks: T15

## Goal
Bricks look alive and the special ones do their thing. The lattice data and `damageBrick` already exist in `src/sim/bricks.ts`.

## Owns
`src/game/bricks/**`. May append to `src/content/bricks.ts` only if a requirement needs a new field.

## Requirements
- `bricksModule`: `init` subscribes to `brickHit` / `brickDestroyed`; one system; one layer (z 30).
- **System:** decay `bricks.flash`; advance animation time.
- **Specials** on `brickDestroyed` (look up `BRICKS[type].special`):
  - every brick: a small dye puff of its `dye` color and a light outward `addForce` at its position.
  - `cell`: a big burst: strong radial force (push outward in 8 directions at ~30 px from center, ≈ 260 px/s) and a large dye bloom; sfx `cell_burst`; small shake.
  - `bomb`: after a 0.08 s fuse, `damageBrick(…, 9, 'bomb')` on the 8 neighbours (chains run through further fuses, not recursion); sfx `bomb`, shake, hitstop 0.03 s, radial force and orange dye.
  - `prism`: if `e.ball`, spawn one extra ball at the brick with the hit ball's speed at a mirrored angle (`spawnBall`); sfx `prism`.
  - `cache`: nothing here (T11 handles the guaranteed drop).
- sfx: `brick_break` on destroy (pitch is set by T15 through combo, so emit it **only if** cause is not `'ball'`/`'fire'`… simpler: T10 does not emit `brick_break`; the director owns it), `brick_hit` on a non-lethal hit, `steel_hit` when `hpLeft === -1`.
- **Draw:** each brick's sprite (`BRICKS[type].sprite`) centered on `brickCenterX/Y`; damage frame = `maxHp − hp` for chrome/obsidian; animated frames for cell/bomb/prism/cache cycling at ~6 fps with a per-cell phase offset; `flash: true` while `bricks.flash > 0`. Fallback when a sprite is missing: a filled rect in the brick's dye color with a 1 px gap.
- Draw must be cheap: up to 216 sprites per frame, no allocations.

## Tests (headless)
Bomb destroys its neighbours and chains through an adjacent bomb but not through steel; prism adds exactly one ball; cell adds force and dye to the fluid; flash decays; destroying the last brick leaves `remaining === 0`.

## Acceptance criteria
- [x] Specials work with tests
- [x] Bricks render with damage states and animation; checked in the browser
- [x] build, test, lint pass; committed

## Out of scope
Scoring (T15), capsule drops (T11), particles (T12).

## Contract changes
- `src/content/bricks.ts`: appended `BRICK_FX` (the module's tunables: animation rate, puff/cell/bomb force and dye, fuse, shake, hitstop, prism spread). No existing export changed.

## Notes for later tickets
- The module exports `litFuses(world)` (bomb fuses still burning). When the last destructible brick is a bomb, `remaining` hits 0 while its fuse is still burning; the director can check `litFuses` if it wants the blast to play before `levelCleared`.
- Bomb sfx, shake, hitstop, force and dye happen when the fuse runs out (5 ticks after the bomb breaks), together with the neighbour damage. Fuses are dropped on `levelStarted`.
- T10 never emits `brick_break`; the director owns it. `brick_hit` / `steel_hit` come from here.
- Prism mirrors the hit ball's `vx` as it is at the moment `damageBrick` runs, keeps `vy` and the speed, and leans a near-vertical split to at least `prismMinSpread` off vertical. It does nothing when `e.ball` is null (bomb, script) or the ball pool is full.
- Radial bursts: a smooth outward ring is pure compression and the solver removes it. Eight separate splats of radius 12 on a ring of 30 px at 260 px/s leave about 90 px/s after one step; with radius 16 or more, or a ring under ~14 px, almost nothing survives. The per-brick puff is therefore one push (along the ball's path, or a per-cell fixed direction), about 20 px/s after a step.
- The level-test layout walls the two cells in, so their burst mostly stays in the hole; cells want open space beside them in real levels.
