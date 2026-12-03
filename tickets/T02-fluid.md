# T02 — Fluid solver
Status: todo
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
- [ ] Implements `Fluid` with no interface changes
- [ ] Obstacles redirect flow; tests prove it
- [ ] No allocations in `step`; perf logged
- [ ] `tools/fluid.html` works and looks like swirling fluid
- [ ] build, test, lint pass; committed

## Out of scope
The in-game plasma renderer (T03), emission from the paddle (T08).

## Contract changes
