# T14 — Devices: vents, vortices, bumpers
Status: done
Wave: 2 · Depends on: T02 T04 · Blocks: T15

## Goal
Level machines that push the plasma and the ball, built from `LevelDef.devices` (`src/content/levels/types.ts`).

## Owns
`src/game/devices/**`, `src/content/devices.ts`.

## Requirements
- `devicesModule`: `init` subscribes to `levelStarted` and builds its device list from `world.level.devices` (reusing a fixed-capacity array, max 12); one system (runs before the fluid step); one layer (z 20).
- **Vent:** each tick `addForce` at its mouth along `dir` (default power 120 px/s, radius default 12) and a little dye in its color. Pulsing when `on`/`off` are set (phase from `world.time`), with a 0.3 s ramp so it breathes. Marks nothing solid.
- **Vortex:** tangential forces at 6 points on a ring of `radius × 0.5` around it (default radius 36, power 120), `spin` sets direction; a faint dye ring so the swirl is visible.
- **Bumper:** pushes a circle `Collider` (r = `radius` default 7, `kick` ≈ 60) into `world.colliders` at level start; `onHit` lights it for 0.15 s, emits sfx `bumper`, a small radial `addForce` + dye puff, and `scoreChanged`-free (no score).
- Devices must be clearly visible but secondary to bricks: sprites `device_vent` (rotated to `dir`), `device_vortex` (frames advance with spin direction), `device_bumper` (frame 1 while lit). Fallback shapes when sprites are missing.
- Tunables in `content/devices.ts`. No allocations per tick.

## Tests (headless)
With a custom level injected (set `world.level` and emit `levelStarted`, or call `startLevel` after temporarily using a test level object): a vent creates flow along `dir`; a pulsing vent is off during its off phase; a vortex creates rotation of the right sign (sample velocities at four points); a bumper registers a collider and its `onHit` lights it; devices are rebuilt on the next `levelStarted`.

## Acceptance criteria
- [x] Three devices work with tests
- [x] build, test, lint pass; committed

## Contract changes
None. Nothing outside the Owns paths was changed.

## Notes for later tickets
- `DeviceDef.power` is a flow speed in px/s, not an acceleration. `ventAccel` / `vortexAccel` in `src/content/devices.ts` convert it (speed ≈ 0.79·sqrt(accel·radius) for a vent, sqrt(accel·radius) for a vortex); tests hold vents and vortices to ±35% of the requested speed over power 60–200.
- Vent: `power` is the speed at the mouth (6 px in front of the center along `dir`); 30 px downstream the jet is about 1.4× faster. `radius` is the jet width. A negative `power` makes an intake (not covered by tests). Pulsing needs both `on` and `off`; the phase comes from `world.time`, so all vents with the same timing breathe together.
- Vortex: `power` is the speed on the ring at `radius × 0.5`; at `radius` the flow is still about 40% of it.
- Bumper: `radius` only changes the collider; the sprite is always 14 px, so keep it near 7. Bumpers are not solid to the plasma.
- A device whose force point sits in a solid cell (a brick) does nothing there: keep vent mouths and vortex rings clear of bricks, steel especially.
- Only the first 12 devices of a level are built (`DEVICES.max`).
- `deviceCount(w)` / `deviceAt(w, i)` from `src/game/devices` expose the live list read-only (tests, tools, a boss that wants to read a vent's `level`).
