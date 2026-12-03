# Plasmabricks

A mobile-first arcade game, developed in the browser and later wrapped for iOS and Android with Capacitor. It follows the same pattern as the sibling project `../captain-blastroid`: docs first, contracts before features, then self-contained tickets run in dependency waves.

**Status: scaffold only.** The game design is not written yet. Still to come, in this order: `docs/design.md`, `docs/tech-stack.md` (stack plus core contracts), `docs/art-direction.md`, `tickets/README.md`.

## What is here

Game-agnostic modules copied from Captain Blastroid, with a placeholder `BootScene`:

- `src/engine/`: fixed-timestep loop, display scaling, scene stack, seeded RNG, pools, typed event bus
- `src/gfx/`: palette, string-grid sprites and sprite cache, bitmap font, `Renderer` and its Canvas 2D implementation
- `src/audio/`: Web Audio mixer, sfxr-style SFX, chiptune sequencer (menu sounds only, no songs yet)
- `src/platform/`: storage, haptics, lifecycle, orientation and store adapters for web and Capacitor
- `src/input/`: Pointer Events binding and keyboard helpers; no input manager yet
- `tools/gallery.html`: dev page for palettes, fonts and sprites

Carried over but still Blastroid-shaped, to be revisited by the design: the 240×400 portrait playfield in `src/engine/display.ts`, the ship colour ramps in `src/gfx/palette.ts`, and stale `Tnn` ticket numbers in comments. Not carried over: PWA plugin and icons, Capacitor shells, menus, save data, release tooling. Port them from the sibling when their tickets come up.

## Conventions

- TypeScript strict. Vite. Vitest. No game framework. Canvas 2D at a fixed low logical resolution.
- **All art is code.** Sprites are string-grid pixel maps compiled by `src/gfx/sprite.ts`. Don't add image or audio files.
- **All sim randomness goes through the world's seeded RNG.** Never call `Math.random()` inside `src/sim`, `src/game` or `src/content` (lint enforces this).
- **No allocations in per-tick hot paths.** Use pools and scratch variables.
- **Tunables live in `src/content/`.** Systems read numbers from content definitions.
- **Cross-module communication uses the event bus.** Don't import another feature folder's internals.
- Pointer Events only for input, and mobile constraints always apply.
- Match the existing code style. Keep comments sparse and explain *why*, not what.

## Commands

```
npm run dev        # vite --host (reachable from phones on LAN)
npm run build      # tsc --noEmit && vite build
npm run test       # vitest run
npm run lint       # eslint + prettier --check
npm run e2e        # playwright smoke
```

## Definition of done

`npm run build`, `npm run test` and `npm run lint` pass. New logic has Vitest coverage where it is pure. Visual work appears in `tools/gallery.html`.
