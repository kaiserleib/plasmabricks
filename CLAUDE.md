# Plasmabricks

A mobile-first arcade game, developed in the browser and later wrapped for iOS and Android with Capacitor. It follows the same pattern as the sibling project `../captain-blastroid`: docs first, contracts before features, then self-contained tickets run in dependency waves.

**Read before working:**
- `docs/design.md`: the game
- `docs/tech-stack.md`: environment (Node PATH!), layout, **contracts**, rules of the road
- `docs/art-direction.md`: neon vaporwave rules, palette, sprite id list
- `tickets/README.md`: ticket index, waves, rules for every ticket

`../captain-blastroid` is the sibling project on the same engine. Port from it freely.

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

`node` is not on the PATH here: run `export PATH=/Users/kaiser/actions-runner/externals/node24/bin:$PATH` first. In a new worktree, `ln -s /Users/kaiser/git/plasmabricks/node_modules node_modules`.

```
npm run dev        # vite --host (reachable from phones on LAN)
npm run build      # tsc --noEmit && vite build
npm run test       # vitest run
npm run lint       # eslint + prettier --check
npm run e2e        # playwright smoke
```

## Definition of done

`npm run build`, `npm run test` and `npm run lint` pass. New logic has Vitest coverage where it is pure. Visual work appears in `tools/gallery.html` or its own tools page. The ticket's acceptance boxes are ticked, its `Status:` is `done`, and the work is committed.
