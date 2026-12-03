# T02 — Fluid solver
Status: done
Wave: 1 · Depends on: T00 · Blocks: T08, T09, T10, T14

## Goal
The plasma. Replace the placeholder in `src/sim/fluid/` with a real-time incompressible fluid solver that implements the `Fluid` interface in `src/sim/types.ts` exactly.

## Owns
`src/sim/fluid/**`, `src/game/flow/**`, `src/content/fluid.ts`, `tools/fluid.html`, `tools/fluid.ts`.

## Requirements
- Jos Stam "stable fluids" on the 60×100 grid: semi-Lagrangian advection of velocity and the three dye channels, pressure projection (Jacobi or red-black Gauss–Seidel, iteration count in `content/fluid.ts`, default ~16), optional vorticity confinement (tunable; a little makes the eddies livelier, which is the look we want).
- Velocities are px/s in playfield units. Walls on all four sides are closed (no flow through), free-slip.
- **Solid cells** (`solid[i] = 1`): zero velocity inside, no flow through their faces, dye doesn't enter; pressure solve treats them as walls so currents visibly bend around brick clusters and squeeze through gaps. `setSolidRect` free → the cell starts empty and flows normally.
- Damping from `content/fluid.ts`: velocity ≈ 0.6/s, dye ≈ 0.35/s exponential; hard clamp on speed (≈ 900 px/s) and dye (≈ 4) so nothing blows up.
- `addForce`/`addDye`: smooth radial falloff (e.g. Gaussian or smoothstep) over `radius` px, skipping solid cells. `sampleU/V`: bilinear, 0 outside the field or inside solids.
- **No allocation in `step`**: preallocate every scratch array in `createFluid()`. Float32Array throughout. Deterministic (same inputs → same arrays).
- Budget: `step()` ≤ 1.0 ms average on a desktop, measured in a Vitest bench-style test that just logs the number (assert a loose ceiling like 4 ms so CI machines don't flake).
- `src/game/flow/index.ts`: keep the system that calls `fluid.step(dt)`.
- `tools/fluid.html`: a dev page showing the field at 3× with the mouse dragging force + dye, a brick-shaped obstacle pattern toggle, and a velocity-arrow overlay toggle. It can draw crudely (T03 does the pretty renderer).

## Tests
Unit tests beside the source: a force creates flow that spreads and decays; total dye is conserved up to the fade; divergence after projection is small; a wall of solid cells blocks flow (velocity on the far side stays near zero); flow goes through a gap in the wall; `sampleU/V` interpolate; nothing is NaN after 600 steps of random forcing; determinism.

## Acceptance criteria
- [x] Implements `Fluid` with no interface changes
- [x] Obstacles redirect flow; tests prove it
- [x] No allocations in `step`; perf logged
- [x] `tools/fluid.html` works and looks like swirling fluid
- [x] build, test, lint pass; committed

## Out of scope
The in-game plasma renderer (T03), emission from the paddle (T08).

## Contract changes
None to the contract files: `Fluid` is implemented as written and nothing outside the Owns paths changed.

Additive, inside `src/sim/fluid`: `createFluid(tuning?)` takes an optional `FluidTuning` (default `FLUID` from `src/content/fluid.ts`) and returns `PlasmaFluid`, which is `Fluid` plus `maxDivergence()` for tests and the dev page.

## Notes for later tickets
- **`addForce` adds velocity, not acceleration.** For a continuous source pass `accel * dt` every tick. A single push of X px/s leaves roughly X/2 after the first step (X/3 for a radius under ~10 px), because the part of a local shove that would compress the fluid is projected away.
- **Jet numbers** (7 splats of radius 10 across a 36 px nozzle, each `-accel * dt` per tick, measured after the flow settles): accel 1500 → ~150 px/s at the nozzle and ~200 px/s in the plume 30–40 px above it; 3000 → 205 / 285; 6000 → 275 / 390; 12000 → 355 / 535; 24000 → 440 / 690. The plume is always fastest a little above the nozzle. At accel 3000 it needs ~1 s to reach 90 px up and ~3 s to reach mid-field; at 12000 about half that.
- **Decay:** after a jet stops, the speed just above it drops to about a third in 0.5 s and a seventh in 1 s; the fastest eddy anywhere halves in roughly 1 s. A stirred field is down to a few px/s after ~8 s.
- **Vents and vortices:** one splat of radius 24 at accel 3000 gives a steady ~225 px/s at the vent and ~340 px/s 40 px downstream. Eight tangential splats on a ring of radius 24 (splat radius 12) at accel 2000 hold ~200–300 px/s around the ring.
- `u`/`v` are rewritten by every `step`. Anything added to them between steps (through `addForce` or by writing the arrays) is picked up, but it is treated as a push, so the values read back after the step are not the values written. A uniform fill of the whole field produces no flow at all: the box is closed.
- `sampleU/V` give full-strength flow right up to a brick face (free slip) and 0 inside the brick.
- Dye in a hard-spinning eddy fades up to ~20% per second faster than `dyeFade` alone (semi-Lagrangian advection); keep emitters topping it up.
- A pocket joined to the rest of the field only through a narrow slot takes the pressure solve a second or two to balance, so a little plasma can stream one way through the slot at first (under 10 px/s in the tests).
- **Cost knobs** in `src/content/fluid.ts` for a "low" plasma quality: `sharpen: 0` saves ~20%, `iterations: 8` another ~20%.
- Do not raise `vorticity` to or above `velocityDamping`: small eddies then never die and the field does not come to rest.
