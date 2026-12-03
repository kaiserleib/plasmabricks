# T10 — Bricks: drawing and specials
Status: todo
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
- [ ] Specials work with tests
- [ ] Bricks render with damage states and animation; checked in the browser
- [ ] build, test, lint pass; committed

## Out of scope
Scoring (T15), capsule drops (T11), particles (T12).

## Contract changes
