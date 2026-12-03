# T13 — HUD
Status: done
Wave: 2 · Depends on: T04 · Blocks: T16

## Goal
Score, lives, plasma energy, combo, active effects and a pause button, drawn outside the action where the screen allows.

## Owns
`src/game/hud/**`.

## Read first
`../captain-blastroid/src/game/hud/` (band layout from `Layout`, `setHudViewport`, pause button hit-testing, tests). `src/engine/display.ts` for `Layout` (logical height 400..520, `playfieldOffsetY`).

## Requirements
- `hudModule`: one layer at z 100, reads the world only (never writes sim state). Export `setHudViewport(layout)` (the coordinator wires it to `display.onResize`) and `hudPauseHit(x, y): boolean` in logical coords for the scene to test taps against.
- The renderer draws in playfield coordinates offset by `r.offsetY`; HUD code targeting the bands sets `r.offsetY = 0` and shake to 0 around its draws and restores them.
- **Top band** (or overlaid on the top 24 px of the playfield when there is no band): score left (6 digits, small or ui font), level name centered small ("1-3 NEON TIDE"), lives right as `icon_life` × n, pause button (`icon_pause`, ≥ 44 CSS px hit area) far right.
- **Bottom band** (or overlaid just under the paddle line): the **plasma energy meter**, the most important HUD element: a wide neon bar (≈ 120 px) that fills cyan → pink, flashes when empty, shows overcharge as a rainbow/white pulse. Next to it, the combo multiplier ("×7") growing/brightening as it climbs, and small timer pips for active effects (`run.effects`: icon letter + shrinking bar each).
- Boss HP bar under the top band when a boss is alive: T17 exports its state; to stay decoupled, listen to `bossSpawned` / `bossHit` / `bossDefeated` and track hp fraction from `hpLeft` (first `hpLeft` + 1 after spawn approximates max; or accept an optional `maxHp` if T17 adds one).
- "TAP TO SERVE" hint (blinking, small font) while `world.phase === 'serve'`, positioned above the paddle; on the very first level also "↑ JET  ↓ PULL" for the first 6 seconds of play.
- No allocations per frame (cache formatted score strings; only rebuild when the number changes).

## Tests
Layout math for band vs overlay modes at logical heights 400, 460, 520; pause hit test; score formatting cache.

## Acceptance criteria
- [x] HUD shows score, level, lives, energy, combo, effects, serve hint; boss bar on boss events
- [x] Works at heights 400–520 (`?h=` flag); checked in the browser
- [x] build, test, lint pass; committed

## Contract changes
None to the contracts. One additive file outside the Owns paths: `tools/sections/hud.ts` (gallery section showing the HUD at 400/460/520, per the definition of done).

Notes for later tickets:
- The coordinator wires `display.onResize(setHudViewport)` in `main.ts`; until then the HUD falls back to a default viewport (no safe-area info, ~1.6 CSS px per logical px for the pause hit area).
- T16: test taps with `hudPauseHit(e.x, e.y)` (logical buffer coords, as in `ScenePointer`) and emit `pauseRequested` / call `input.releaseStick()`; the HUD itself never emits.
- T17: `bossSpawned` may carry an optional `maxHp`; without it the bar is full until the first `bossHit` and takes `hpLeft + 1` as the max. The bar label is the boss id upper-cased.
- The HUD module has one system that only advances its own timers (blink, flashes, effect bar lengths); it reads but never writes the world.
