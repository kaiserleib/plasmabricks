# T09 — Ball physics
Status: todo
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
- [ ] All collision cases implemented and tested; fuzz test passes
- [ ] Flow visibly bends the ball (tested numerically)
- [ ] build, test, lint pass; committed

## Out of scope
Score, combo, lives (T15). Multiball spawning (T11 uses `spawnBall`).

## Contract changes
