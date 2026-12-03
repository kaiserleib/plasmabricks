# T08 — Paddle and plasma emission
Status: done
Wave: 2 · Depends on: T01 T02 · Blocks: T15, T18

## Goal
The paddle moves from `world.input` and breathes plasma into `world.fluid`. This is the game's signature feel: spend time making the jet satisfying.

## Owns
`src/game/paddle/**`, `src/content/paddle.ts`, `tools/sections/paddle.ts` (optional).

## Requirements
- `paddleModule` with one system (runs first in the sim) and one layer (z 50).
- **Movement:** stick/keys: velocity = `moveX × maxSpeed` (≈ 300 px/s) with quick acceleration smoothing (reach full speed in ~60 ms). Mouse (`targetX !== null`): move toward the target at up to ≈ 900 px/s. Clamp so the paddle stays inside the field. Maintain `prevX`, `vx`. Width: `PADDLE_BASE_W`, or 54 while `run.effects.wide > 0`, changing smoothly over ~0.15 s.
- **Energy and emission** (numbers in `content/paddle.ts`, starting from design.md "The plasma"): requested `input.emit` is applied only if energy allows; `paddle.emit` holds the applied value. Drain ∝ |emit| (jet full = 1/3.2 per s, intake half that), recharge 1/4 per s after 0.35 s idle. `run.effects.overcharge > 0`: no drain and ×1.4 force. Emit `plasmaChanged` per the contract comment and `energyEmpty` once when the reserve hits zero while emitting (plus sfx `energy_empty`).
- **Jet:** each tick add upward force along the paddle's top edge (several `addForce` points across the width, radius ≈ 10 px) scaled by emit, leaning sideways with `paddle.vx` (≈ 35%). Add dye there: cyan at low throttle blending to hot pink at full; overcharge adds white. Tune so a full jet clearly lifts a ball in the lower half of the field and creates rolling eddies at its edges, and half throttle is a gentle updraft.
- **Intake:** pull fluid toward the paddle's top center from a cone above it (forces at a few points 20–70 px above, directed at the nozzle), violet dye.
- During `world.phase === 'serve'` emission still works (it's fun to play with), and costs energy.
- Draw: `paddle_l` + tiled `paddle_m` + `paddle_r` sprites at the interpolated x, and a nozzle glow strip whose brightness follows `paddle.emit` (pink/cyan for jet, violet for intake). The fallback when sprites are missing is a plain rect so the game is visible before T04's art is present.
- No allocations per tick.

## Tests (headless, `createHeadlessGame`)
Paddle follows stick and mouse and clamps at walls; energy drains, blocks emission at zero, recharges after the delay; overcharge doesn't drain; a full jet for 1 s produces upward fluid velocity above the paddle (sample `fluid.sampleV` < 0 some 40 px above) and intake produces downward flow there; `plasmaChanged` fires on start/stop.

## Acceptance criteria
- [x] Movement, energy, jet and intake as specified, with tests
- [x] Looked at in the browser (`npm run dev`, `?debug`): the jet makes visible swirling plasma
- [x] build, test, lint pass; committed

## Out of scope
Ball bounce off the paddle (T09), HUD energy meter (T13).

## Contract changes
None. Notes for later tickets:
- All numbers are in `src/content/paddle.ts` (`PADDLE`).
- Jet force is `accel × emit³` (accel 12000 px/s² per splat), not linear, so half throttle is gentle: measured 40 px above the nozzle after 1.5 s, emit 0.25 → ~15 px/s, 0.5 → ~230, 0.75 → ~355, 1 → ~520. Full intake pulls ~280 px/s downward at the same point.
- The jet sways on two slow sines of `world.time` (`flutter`), which is what sheds the eddies. It is deterministic and uses no RNG.
- After the reserve runs dry the nozzle stays shut until the throttle is released or the reserve is back to `resumeAt` (0.2), so a held throttle fires in bursts. `energyEmpty` fires once per run-dry.
- The reserve refills on `levelStarted`.
- `paddle.vx` is the distance actually travelled / dt (0 against a wall, up to 900 in mouse mode).
- The 8 px sprite is drawn 1 px above `PADDLE_Y` so its 6 px body covers the hitbox and the 2 px nozzle strip sits above it.
