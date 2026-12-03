# Tech Stack & Architecture — Plasmabricks

Same stack and reasoning as `../captain-blastroid/docs/tech-stack.md` (read it for the "why"): strict TypeScript, Vite, Canvas 2D at 240×400 logical px, no framework, all art and audio generated in code, a fixed 60 Hz deterministic sim that runs headless in Vitest, Playwright for a browser smoke test. First release is a web app on GitHub Pages; Capacitor comes later, and the platform adapters for it are already in `src/platform/`.

**The sibling is a parts bin.** `../captain-blastroid` has working menus, HUD, fx, save data, input stick, PWA plugin and test bots built on this same engine. Port and adapt from it rather than writing from scratch, but leave shmup ideas behind.

## Environment

`node` is not on the PATH on this machine. Before any npm command:

```
export PATH=/Users/kaiser/actions-runner/externals/node24/bin:$PATH
```

In a fresh git worktree there is no `node_modules`; link the main checkout's instead of installing:

```
ln -s /Users/kaiser/git/plasmabricks/node_modules node_modules
```

Commands: `npm run dev`, `npm run build` (tsc + vite), `npm run test`, `npm run lint`, `npm run format`, `npm run e2e`.

Balance tools: `npm run balance` prints the bot report (see `tests/sim/`; `RUNS`, `BOTS`, `LEVEL`, `ZONE` env vars narrow it), `npm run probe` prints what the jet and intake do to a falling ball. `npm run test:sim` has the jetter bot clear every level and a whole campaign while checking no ball ends up inside anything (minutes). `TRACE=1 LEVEL=9 BOT=tracker npx vitest run tests/sim/trace.test.ts --silent=false` prints one bot run (add `MAP=1` for the brick map) when a level misbehaves. A full balance run is about 20 minutes on one core: run four shells with `ZONE=1..4`.

URL flags (dev builds only, except `?seed`):

| Flag | Effect |
|---|---|
| `?level=N` | Start straight in campaign level N (1-based, 1–20) |
| `?save=fresh` / `?save=all` | Use a throwaway in-memory save: a new player, or everything unlocked with three stars. The stored save is untouched |
| `?seed=XXXX` | Seed for the run's RNG (works in production builds too) |
| `?debug` | Draw hitboxes (bricks, paddle, balls, capsules, colliders) and the perf readout: FPS, ticks/s, plasma quality, sim / render / frame ms, ball, capsule and particle counts |
| `?perf` | `window.__perf` without drawing anything extra (`?debug` implies it) |
| `?mute` | Start with audio muted |
| `?demo` | Preview the web demo: only zone 1 is playable, later zones read "FULL GAME ON IOS AND ANDROID". The Pages workflow ships it with `VITE_WEB_DEMO=1`; the native shell ignores it (`demoLevelCount` in `src/ui/campaign.ts`) |
| `?h=480` | Force the logical buffer height (HUD layout checks; below 440 the HUD overlays the playfield) |
| `?boot` | Show the scaffold boot screen instead of the title |

Dev hooks on `window.__scene` (dev builds): `name()` (top scene), `depth()`, `items()` (menu items with `cssX`/`cssY` click centres), `world()` (the running world), `pause()` (CSS-px centre of the HUD pause button), `flow`. With `?perf` or `?debug`, `window.__perf()` returns the last one-second window (`fps`, `tps`, `sim`, `render`, `frame` ms and their maxima), entity counts, and `run`: totals since `window.__perf.reset()` (see `src/debug/overlay.ts`). `e2e/perf.spec.ts` asserts on it.

## Mobile requirements (from day one)

Pointer Events only; `touch-action: none`; no hover-dependent UI; tap targets ≥ 44 CSS px; safe-area insets honored; auto-pause when hidden; AudioContext created in the first gesture; no allocations in per-tick hot paths; persistence only through `platform.storage`. Target: 60 fps on a 2021 mid-range Android phone.

## Layout

```
src/
  main.ts                 boot
  engine/                 loop, display, scene stack, rng, pool, events (GameEvents)
  sim/
    types.ts              CONTRACT: constants, Intent, Ball, Capsule, Paddle, Effects, Collider, Fluid
    world.ts              CONTRACT: World, RunState, System, DrawLayer, createWorld
    bricks.ts             CONTRACT: brick lattice, loadBricks, damageBrick
    spawn.ts              CONTRACT: spawnBall, spawnStuckBall, spawnCapsule
    fluid/                the solver (T02)
  content/                all tunables and data: bricks, levels, per-module tuning
  game/
    module.ts             CONTRACT: GameModule
    modules.ts            the ordered module list (SIM_MODULES, MODULES)
    game.ts               createGame / createHeadlessGame
    paddle/ ball/ bricks/ capsules/ devices/ boss/ director/ flow/ hud/
  gfx/                    renderer, sprites, font, palette; fx/ (T12); plasma/ (T03)
  art/                    *.sprites.ts (T04)
  backgrounds/            (T03)
  audio/                  mixer, sfx presets, sequencer, songs/
  input/                  (T01)
  meta/                   save data (T07)
  ui/, scenes/            menus and flow (T16)
  platform/               storage, haptics, lifecycle adapters
tools/                    gallery and other dev pages
tests/                    cross-module specs and bots; unit tests sit beside source
e2e/                      Playwright
```

## Contracts

The contracts are the code files marked CONTRACT above plus `GameEvents` in `src/engine/events.ts`. **Read them; they are short and commented.** Rules:

- Change contracts only additively (new optional fields, new events at the end, new functions). Record every change in your ticket's "Contract changes" section.
- Never change an existing event payload, constant, or the order of `BRICKS`.

### Modules

Every feature is a `GameModule` (`src/game/module.ts`) exported from its folder's `index.ts`: an optional `init(world)` to subscribe to events, `systems` that run each tick, and `layers` that draw. `src/game/modules.ts` already imports every module from a placeholder file, **so a ticket replaces its own placeholder and never edits the list**.

System order (= module order): input → paddle → devices → flow (fluid step) → ball → bricks → capsules → boss → director, then presentation: background, plasma, fx, hud.

Draw z: background 0, plasma 10, devices 20, bricks 30, boss 35, capsules 40, paddle 50, balls 60, fx 70, hud 100.

### Who owns which state

| State | Writer |
|---|---|
| `world.input` | input module (or the bot/test) |
| `world.paddle` | paddle module |
| `world.fluid` | flow module steps it; anyone may `addForce` / `addDye`; `sim/bricks.ts` keeps the solid mask for bricks |
| `world.balls` | ball module (others spawn through `sim/spawn.ts`) |
| `world.bricks` | only through `sim/bricks.ts` (`setBrick`, `damageBrick`, `loadBricks`) |
| `world.capsules`, `world.run.effects` | capsules module |
| `world.colliders` | devices and boss push; director clears on level load; ball module resolves bounces |
| `world.run.score/combo/lives`, `world.phase`, `world.level` | director |

### Rules of the road

- Modules talk through `world.events`. Import only from `engine/`, `sim/`, `gfx/`, `content/`, `audio/`'s index, `platform/`, and another folder's `index.ts`.
- All sim randomness comes from `world.rng`. `Math.random()` is banned in `src/sim`, `src/game`, `src/content` by lint. (Presentation code may use its own rng.)
- Event dispatch is synchronous. Release pooled objects with `pool.release()`; compaction happens at the end of the tick.
- The sim must run without a DOM: nothing under `src/sim`, `src/game/*` systems, or `src/content` may touch `window`, `document` or canvas at import or in `update`. Drawing code only runs from `layers`.
- Set `prevX/prevY` at the start of your system's tick for anything you move; draw with `lerp(prev, cur, alpha)`.
- Sounds: `world.events.emit('sfx', { id, x })`. Ids are listed in `src/audio/presets.ts`; an unknown id warns once and is silent, so you can emit ids before T05 lands. The id list is in T05's ticket.
- Sprites: draw with `r.sprite(id, x, y)`. Ids are listed in `docs/art-direction.md`. Until T04 lands a missing sprite draws nothing; `?debug` shows hitboxes.

## Testing

- Pure logic gets Vitest unit tests beside the source.
- `createHeadlessGame()` (`src/game/game.ts`) builds a DOM-free game; set `game.world.input` and call `game.step(1/60)`. Use it for behavior tests ("a served ball breaks a brick within 10 s").
- Any `tools/*.html` page is built and served automatically (no config edit needed).
- Visual work shows up in `tools/gallery.html` (drop a file in `tools/sections/`; sprites in any `src/**/*.sprites.ts` appear automatically).
