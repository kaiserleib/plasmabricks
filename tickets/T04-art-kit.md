# T04 — Neon art kit: palette and sprites
Status: done
Wave: 1 · Depends on: T00 · Blocks: T10–T14

## Goal
Every sprite in art-direction.md's sprite list (except the four `core_*`), in a neon vaporwave palette, visible in the gallery.

## Owns
`src/art/**` (new: `*.sprites.ts` files and an `index.ts` that imports them all), `src/gfx/palette.ts`, `src/gfx/palette.test.ts`, `tools/sections/**`, `tools/gallery.*`.

## Read first
`src/gfx/sprite.ts` (`defineSprite`, string grids, frames, anchors), `src/gfx/spriteCache.ts`, `../captain-blastroid/src/gfx/reference.sprites.ts` for how good sprites are written with ramps and palettes.

## Requirements
- **Palette:** replace the shmup ramps in `palette.ts` with the vaporwave set from art-direction.md: one 4–5 step ramp per brick color, chrome, steel, void/indigo backgrounds, and a `UI` ramp that keeps every key the font and `src/gfx/ui.ts` currently read (check usages; keep the `snes()` helpers, `mix`, `OUTLINE`, `WHITE`, `BLACK`, `RAMPS`). Update the palette test.
- **Sprites:** every id in the table with exactly the sizes and frame counts given. Anchors: center. Bricks are drawn by their center, so a 20×12 sprite centered on `brickCenterX/Y` must land on the lattice with the 1 px gap on the right and bottom.
- Quality bar: these are the whole look of the game. Bevels and highlights on bricks, a real sense of glow (lighter core, saturated rim, darker same-hue outline), readable capsule letters (M W O B S F C ♥), a ball that reads against any plasma color (white-hot core, thin dark outline).
- `src/art/index.ts` side-effect-imports every sprite file. The coordinator imports it from `main.ts` on merge.
- Gallery: the Sprites section picks the files up automatically; add a "Bricks on plasma" section that shows a sample layout over a pink/cyan gradient so contrast can be judged, and update the palette section if needed.
- A Vitest test asserts every contract id exists with the right frame size and count.

## Acceptance criteria
- [x] All listed sprites exist; test proves ids, sizes, frames
- [x] Palette is vaporwave; nothing shmup-named remains exported unless something still imports it
- [x] Gallery shows everything; you looked at it (run the dev server and screenshot or inspect) and it looks good
- [x] build, test, lint pass; committed

## Out of scope
Core (boss) sprites (T17), backgrounds and plasma (T03), the title logo (T16).

## Contract changes
None to the CONTRACT files. Notes for later tickets:

- `src/gfx/palette.ts`: all shmup ramps removed (nothing imported them). New exports: `PINK ORANGE YELLOW MINT CYAN VIOLET MAGENTA BLUE CHROME STEEL OBSIDIAN` (all `NeonRamp`: `outline dark base light hot`), `VOID`, `SUNSET`, `NEON` (flat base colors), `BRICK_RAMPS` (brick id → ramp, for shards), type `NeonRamp`. `UI` keeps every old key and adds `textPink`, `textCyan`, `select`.
- `device_vent` is defined with `rotations: 16`, so `r.sprite('device_vent', x, y, { rot })` works; it is crispest at the four cardinal directions.
- `src/art/grid.ts` has `over()`, `paint()` and `rampPal()` for composing grids (T17 may reuse them for cores).
- The coordinator still needs to add `import './art';` to `src/main.ts` (outside this ticket's Owns paths).
