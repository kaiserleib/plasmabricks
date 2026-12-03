# T11 — Capsules and effects
Status: done
Wave: 2 · Depends on: T04 · Blocks: T15

## Goal
Capsules drop from bricks, drift with the plasma, and grant the effects in design.md "Capsules".

## Owns
`src/game/capsules/**`, `src/content/capsules.ts`.

## Requirements
- `capsulesModule`: `init` subscribes to `brickDestroyed`; one system; one layer (z 40).
- **Drops:** on `brickDestroyed`, roll `world.rng.chance(level.capsuleRate ?? 0.12)` (always for `special === 'cache'`), pick a kind from weighted odds in `content/capsules.ts` (life rare, ≈ 3%; don't drop `barrier` while one is held, or `life` at max lives), `spawnCapsule`. No drops while `world.phase !== 'play'`. At most 4 capsules falling at once (caches excepted).
- **Motion:** fall at 55 px/s, plus drift: velocity eased toward (fluid velocity × 0.6 + fall) so a jet can blow a capsule back up and intake pulls it in. Bounce softly off side walls; clamp so it can't leave through the top. Released below the floor.
- **Catch:** overlap with the paddle rect → release, emit `capsuleCollected`, sfx `capsule_get`, haptic light, apply:
  - `multiball`: each active, non-stuck ball spawns two more at ±20° (respect `TUNING.maxBalls`).
  - `wide` 20 s, `overcharge` 10 s (also refill energy), `slow` 10 s, `fire` 8 s, `catch` 15 s: set `run.effects.<kind>` to the duration (re-catching refreshes), emit `effectStarted`.
  - `barrier`: `effects.barrier = 1`. `life`: `run.lives = min(lives + 1, TUNING.maxLives)`, sfx `extra_life`.
- **Timers:** count down timed effects only while `phase === 'play'`; emit `effectEnded` + sfx `effect_end` when one reaches 0. When catch ends, serve any stuck balls (set `world.input.launch`-independent: unstick them with an upward launch… simplest: leave them stuck; the player serves).
- On `levelStarted` and `lifeLost`: clear timed effects (keep barrier on level start? no: clear everything).
- **Draw:** `capsule_<kind>` sprite, 4 frames cycling; fallback: colored rect with the kind's first letter.

## Tests (headless)
Cache always drops; drop rate roughly matches over many seeded trials; fluid velocity moves a capsule; catching applies each effect; multiball triples balls and respects the cap; timers expire and emit; nothing drops outside play.

## Acceptance criteria
- [x] All eight capsules work with tests
- [x] build, test, lint pass; committed

## Out of scope
How paddle/ball react to effects (T08, T09 read `run.effects`). HUD timers (T13).

## Contract changes
None. Notes for other tickets:
- `src/game/capsules/index.ts` also exports `applyCapsule(w, kind)` and `pickCapsuleKind(w)` (debug tools, bots, tests).
- Overcharge writes `world.paddle.energy = 1` on catch (the ticket asks for the refill; the paddle module owns the field otherwise).
- Capsules keep falling and can be caught during `serve`; they freeze in `clear`/`over`. Effect timers only run in `play`.
- `effectStarted` is emitted for the five timed effects only, not for barrier, life or multiball (`capsuleCollected` covers those).
- When catch ends, stuck balls stay stuck; the player serves them.
- The +50 score for a catch is the director's (T15), from `capsuleCollected`.
