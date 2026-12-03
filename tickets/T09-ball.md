# T09 — Ball physics
Status: done
Wave: 2 · Depends on: T02 · Blocks: T15, T18

## Goal
The ball: served from the paddle, carried by the plasma, bouncing off walls, paddle, bricks and colliders, with rock-solid collision.

## Owns
`src/game/ball/**`, `src/content/ball.ts`.

## Requirements
- `ballModule`: one system, one layer (z 60). Numbers in `content/ball.ts` from design.md "The ball".
- **Stuck balls** ride the paddle (`x = paddle.x + stuckDx`, on top of it). Serve when `input.launch` or `input.emit > 0.3`: launch upward at the level's `ballSpeed` with an angle from `stuckDx` and paddle velocity (never flatter than 30° from horizontal); emit `ballServed` and sfx `serve`.
- **Flow coupling:** `v += (fluidVelocityAtBall − v) × drag × dt` (drag ≈ 2.2/s); then speed regulation: clamp to `[ballSpeedMin, ballSpeedMax] × base` (from `TUNING`) and relax toward base at ≈ 0.8/s. `run.effects.slow > 0` scales base by 0.7. The ball also stirs the fluid a little (`addForce` along its velocity, small radius, ≈ 6% of its speed) and leaves a faint white dye trail.
- **Anti-stall:** if |vy| < 25 px/s for 1.5 s, steer vy away from zero (toward the paddle if above mid-field bricks… keep it simple and deterministic).
- **Collisions**, with sub-stepping so a fast ball never tunnels (max travel per sub-step ≤ ball radius):
  - Walls: left, right, top reflect; emit `ballWall` + sfx `wall_hit`.
  - Paddle: only when moving down and crossing the paddle top; reflect with the angle-by-offset rule (center straight up, edges ±65°) plus 25% of `paddle.vx`; emit `ballPaddle`, sfx `paddle_hit`, haptic light. With `effects.catch > 0` the ball sticks instead (`stuck = true`, keep `stuckDx`).
  - Bricks: circle vs lattice cells using `sim/bricks.ts` (`brickAt`, `colAt`, `rowAt`, `brickLeft/Top`). Resolve the nearest penetrating cell, reflect on the correct axis (corner hits reflect on the dominant axis; never stick inside a brick), call `damageBrick(w, col, row, 1, 'ball', ball)`. One brick per sub-step. With `effects.fire > 0`: `damageBrick(..., 9, 'fire', ball)` and don't reflect unless the brick is indestructible.
  - Colliders (`world.colliders`, active only): box and circle; reflect about the contact normal, add `kick` along it, call `onHit`, emit `ballCollider`.
  - Floor: below `WORLD_H + r` the ball is released; emit `ballLost { x, left }` (left = remaining active, non-released balls) and sfx `ball_lost`. If `effects.barrier > 0` and the ball reaches y ≥ WORLD_H − 6 moving down: reflect upward, decrement `effects.barrier`, emit `barrierSaved`, sfx `barrier_save`.
- Maintain `prevX/prevY`, `age`. No allocations per tick.
- Draw: `ball` sprite (or `ball_fire` when fire is on) at the interpolated position, with a short trail of 4 fading positions; fallback to `r.circle` if the sprite is missing.

## Tests (headless)
Serve launches and emits; wall, paddle (center vs edge angle), brick (top, side, corner) bounces; a ball fired at 400 px/s at a single brick never tunnels (property test over many angles/offsets using `world.rng`); fire pierces; catch sticks; barrier saves once; ball lost emits with the right `left`; a uniform upward fluid velocity lifts a slow ball; speed stays inside the band over 60 s of random flow; no ball ever ends a tick inside a brick or outside the side walls (fuzz 5 seeds × 60 s on the test level with random input).

## Acceptance criteria
- [x] All collision cases implemented and tested; fuzz test passes
- [x] Flow visibly bends the ball (tested numerically)
- [x] build, test, lint pass; committed

## Out of scope
Score, combo, lives (T15). Multiball spawning (T11 uses `spawnBall`).

## Contract changes
None: no contract file was touched. Everything is inside `src/game/ball/**` and `src/content/ball.ts`.

## Notes for later tickets
- **Flow coupling differs from the literal formula in calm plasma.** `v += (flow − v) × drag × dt` as written brakes the ball whenever the plasma is still, which pins it at the bottom of the speed band (0.7 × base) for most of a level. The ball's own `− v` share is therefore scaled by `min(1, |flow| / BALL.gripFlow)` (120 px/s): at and above that flow speed the law is exactly the ticket's, in still plasma the ball keeps its base speed. Set `gripFlow` near 0 to get the literal law back.
- **Paddle bounce floor is 15° from horizontal, serve floor is 30°.** The ticket's ±65° edge angle is already 25° from horizontal, so the 30° rule can only apply to serves; `BALL.minBounceAngle` stops a fast paddle from flattening a bounce further.
- A dead-center serve from a still paddle leans 8° left or right (one `world.rng` draw) instead of going straight up.
- A catch also emits `ballPaddle` (plus sfx and haptic), so the combo resets on a catch just as on a bounce. A caught ball stays put until tap or jet, also after the catch timer ends.
- Nothing moves unless `world.phase` is `serve` or `play`.
- Fire damages every brick the ball overlaps in a sub-step (not one), so a fire ball can never come to rest inside a brick.
- Colliders: a ball is always pushed out of an active collider, but `onHit`, the kick and `ballCollider` only happen when it was moving into it. If a moving collider presses the ball into bricks or a wall, the ball goes back to where the sub-step started and its velocity is reversed; walls and bricks always win. A bumper kick can exceed the speed band for one tick; regulation pulls it back to 1.7 × base on the next.
- A brick set on top of a ball (`setBrick` from a boss) ejects it through the nearest face that opens onto free space.
- Per-ball extras (stall timer, draw trail) live in a WeakMap inside the module, keyed by the pooled object and reset when its `id` changes: always spawn through `sim/spawn.ts` so the id is fresh.
- `baseSpeed(world)` is exported from `src/game/ball` (level speed × slow factor).
- The ball stirs the plasma with `velocity × 3.6 × dt` per tick (radius 6) and drops `1.5 × dt` of white dye (radius 5). Both are untuned against the real renderer; T18 should eyeball them.
