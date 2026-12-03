# T17 — Cores (bosses)
Status: done
Wave: 3 · Depends on: wave 2 · Blocks: T18

## Goal
The four zone cores from design.md "Cores": machines that take ball hits and fight back through the plasma.

## Owns
`src/game/boss/**`, `src/content/bosses.ts`, `src/art/cores.sprites.ts` (and one import line in `src/art/index.ts`), `tools/sections/cores.ts`.

## Requirements
- `bossModule`: on `levelStarted`, if `world.level.boss` is set, spawn that core; one system (after capsules, before director); one layer (z 35). Export `bossAlive(): boolean`-style state only through events: emit `bossSpawned { id }` on spawn, `bossHit { id, hpLeft, x, y }`, `bossDefeated { id, x, y }`. Add `maxHp` to `bossSpawned` as an additive optional field so the HUD can scale its bar.
- A core is one box `Collider` in `world.colliders` (≈ 40×28) that follows the core; `onHit` deals 1 damage (fire ball: 2) with a 0.15 s per-ball re-hit guard, flashes, emits `bossHit`, sfx `boss_hit`, small `addForce` recoil. Its cells are marked solid in the fluid (`setSolidRect` old rect free, new rect solid, snapped to cells, only when the snapped rect changes) so plasma flows around it. A core never overlaps a brick: movement paths stay inside the open middle (rows 3–7, columns 3–8: x 60–180, y 64–124).
- Shared framework: hp, phases by hp fraction, attack timers on `world.time`/`world.rng`, telegraphs (a 0.6 s glow/dye tell before every attack so the player can react), death sequence (1.2 s: bursts of dye and force, sfx `boss_down`, then `bossDefeated`). Attacks emit sfx `boss_attack`.
- **Sunspot** (hp 12): sways x 80–160 on a sine; every 5 s (4 s below half hp) a downdraft: strong downward force in a 50 px wide column under it for 1.2 s, orange dye. Below half hp also drops a row of 3 `a`-type bricks beneath itself every 12 s if those cells are empty (`setBrick`).
- **Undertow** (hp 16): drifts slowly in a figure-eight; a constant vortex around it (alternating spin every 8 s, teal dye) that curves balls; every 7 s a pull-then-fling pulse (inward force 0.8 s, then outward 0.3 s); at 2/3 and 1/3 hp places steel shutters (2 `#` bricks) at fixed cells left and right.
- **Strobe** (hp 14): three sockets (x = 72, 120, 168 at y ≈ 90); lit (vulnerable, collider active) in one socket for 3.5 s, then dark for 1.2 s (collider inactive, drawn as a ghost) while it jumps to another; when it lands it fires a sideways shockwave in the plasma. Two bumpers flank the sockets (it pushes its own bumper colliders).
- **Mainframe** (hp 24, three phases): phase 1 shielded (hits do 0, sfx `steel_hit`) until the four `P` battery bricks in the level are broken (check a set of cells listed in `content/bosses.ts`; if the level has none, skip the shield); phase 2 paired side vents that reverse every 6 s and a slow sway; phase 3 (below 1/3) adds a rebuild: every 10 s re-places a row of 6 `2` bricks above itself if empty, and faster downdrafts.
- Sprites `core_sunspot`, `core_undertow`, `core_strobe`, `core_mainframe` (≈ 40×28, 2+ frames, vaporwave palette, clearly "machine with a glowing heart"), drawn with flash on hit and a phase tint. Fallback rect if missing.
- All numbers in `content/bosses.ts`. No allocations per tick. Sim code stays DOM-free.

## Tests (headless, inject a level object with `boss` set and emit through `startLevel` or a local helper)
Each core spawns with a collider; hits reduce hp and emit; re-hit guard works; defeat emits once and deactivates the collider and frees its solid cells; Sunspot's downdraft makes downward fluid flow beneath it; Strobe is invulnerable while dark; Mainframe's shield holds until batteries are gone; cores never leave their bounds over 120 s.

## Acceptance criteria
- [x] Four cores implemented with tests
- [x] Sprites in the gallery
- [x] build, test, lint pass; committed

## Out of scope
Level layouts (T15), boss HP bar (T13 listens to your events), music.

## Contract changes
- `src/engine/events.ts`: `bossSpawned` payload gained an optional `maxHp?: number` (additive; the HUD already reads it).
- No other file outside Owns was touched. `src/art/index.ts` got its one import line.

## Notes for later tickets
- **Batteries:** the Mainframe does not import `MAINFRAME_BATTERIES`. At spawn it treats every `special: 'cell'` brick in the lattice as a battery (up to 16); the shield holds while any of those cells still holds a cell brick. A level with no `P` bricks starts unshielded.
- **Strobe is 24×28, not 40×28**, so its outer sockets (x 72 and 168) stay inside the open middle (x 60–180). Its two bumpers sit at (96, 112) and (144, 112), r 7, inside the middle too: the level needs no bumper devices of its own.
- **Bricks the cores place** (all inside the open middle, never on a ball, never in the body): Sunspot row 6, three `a` under itself; Undertow steel at (3,6)/(8,6) then (3,4)/(8,4); Mainframe row 3, columns 3–8, `2`. Sunspot's and Mainframe's bricks are destructible, so they count toward `bricks.remaining` and the level clear.
- **Moving bodies:** Sunspot, Undertow and Mainframe move their collider every tick (≤ ~36 px/s) and Strobe's appears in place (it waits while a ball overlaps the socket). The ball module has to push a ball out of a box collider that has moved onto it.
- `bossHit` is not emitted for shielded hits (they play `steel_hit`). `bossDefeated` comes 1.2 s after the killing `bossHit` (`hpLeft: 0`); the collider is already inactive and the cells free during that time.
- The core keeps running in `serve` (only `over` freezes it), so attacks continue while a ball waits on the paddle.
- Measured flow (empty arena): downdraft 150–250 px/s in the first 60 px under the core; Undertow's ring 120–240 px/s, fling ~260 px/s at the flanks; Strobe's shockwave peaks ~400 px/s and is under 100 px/s 0.4 s later; Mainframe's crossflow 130–190 px/s beside it. All tunable in `src/content/bosses.ts`; none of it has been played against the real ball yet.
- Sunspot's own brick row blocks its downdraft while it is directly above the row; if that reads as too kind, move `SUNSPOT.brickRow` to 7 or shorten the row.
- `tools/gallery.html` → "Cores" runs each core live with HIT / BATTERIES buttons.
