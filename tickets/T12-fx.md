# T12 — FX and juice
Status: todo
Wave: 2 · Depends on: T04 · Blocks: T18

## Goal
Everything that makes hits feel good: shards, sparks, popups, toasts, shake, hitstop, haptics. Driven entirely by events.

## Owns
`src/gfx/fx/**`.

## Read first
`../captain-blastroid/src/gfx/fx/` (particles, popups, toasts, shake, hitstop, fxSystem, tests). Port and re-theme.

## Requirements
- `fxModule` (`src/gfx/fx/index.ts`): `init` subscribes; one system (runs after the sim); layers at z 70 (particles, popups) and z 95 (toasts). Keep exporting `setHitstopSink`.
- Pooled particles (≥ 256), no allocations per tick, own rng (not `world.rng`: fx must never change the sim).
- Reactions:
  - `brickDestroyed`: 5 square shards in the brick's color (from `BRICKS[type].dye`), gravity, short life; a 2-frame white flash rect.
  - `brickHit`: 2 sparks; steel: grey sparks.
  - `ballPaddle` / `ballWall` / `ballCollider`: a tiny ring or 3 sparks at the contact.
  - `scoreChanged`: popup `+N` at (x, y) in the small font, color stepping pink → yellow → white with combo; `comboChanged` at ×4, ×8, ×16: a brief centered "×8" flourish.
  - `capsuleCollected`: ring burst in the capsule's color + toast with the effect name ("WIDE", "MULTIBALL", …).
  - `ballLost`: downward streak at x; `lifeLost`: shake 3 px 0.25 s, haptic heavy. `barrierSaved`: floor flash line.
  - `bossHit`: sparks; `bossDefeated`: staged big burst (40+ particles over 0.6 s), shake, hitstop.
  - `levelCleared`: confetti of neon shards from the top.
  - `shake`, `hitstop`, `haptic`, `toast` events: apply shake to `r.shakeX/Y` (decaying, max 3 px), call the hitstop sink, `platform.haptics.impact` (only if a `setHapticsEnabled(true)` flag is on; default on), queue toasts (one line, top third, 1.2 s).
- A draw layer for `effects.barrier > 0`: a pulsing neon line along the floor (y = WORLD_H − 4).
- Ball trail and paddle glow are **not** here (T09/T08 draw their own).

## Tests
Particle pool never exceeds capacity and never allocates after init; shake decays to exactly 0; events spawn the expected counts; fx never touches `world.rng` (run a headless game with and without fx attached and compare sim state after 600 ticks).

## Acceptance criteria
- [ ] All reactions implemented
- [ ] Determinism test passes
- [ ] build, test, lint pass; committed

## Contract changes
