# T03 — Plasma renderer and zone backgrounds
Status: done
Wave: 1 · Depends on: T00 · Blocks: T18

## Goal
Make the plasma gorgeous and give each zone a backdrop. See art-direction.md "Plasma look" and "Backgrounds".

## Owns
`src/gfx/plasma/**`, `src/backgrounds/**`, `tools/plasma.html`, `tools/plasma.ts`.

## Read first
`../captain-blastroid/src/backgrounds/` for the cached-canvas background pattern.

## Requirements
### Plasma (`src/gfx/plasma/index.ts` → `plasmaModule`, one layer at z 10)
- Reads `world.fluid` (`r`, `g`, `b`, `solid`; 60×100) every frame and writes an `ImageData` on a 60×100 offscreen canvas, then draws it scaled to 240×400 on the renderer's `ctx` **with image smoothing on** and additive blending (`globalCompositeOperation = 'lighter'`), then restores smoothing off and the composite mode. Respect `r.offsetY` and shake.
- Tone curve: soft knee so dense dye goes toward white-hot instead of clipping; a small color cross-bleed at high intensity. Precompute as a 256-entry LUT; the per-frame loop is a tight loop over 6000 cells with no allocation.
- Cheap bloom: a second, larger-radius pass at low alpha (e.g. draw the 60×100 canvas through a 30×50 downsample). Quality setting `'high' | 'low'` exported as `setPlasmaQuality()`; low skips bloom.
- A subtle velocity shimmer is welcome if it stays cheap (e.g. brighten by speed), but dye must be the star.
- The fluid placeholder never moves, so build `tools/plasma.html` with your own fake animated dye field (swirling noise blobs written into a `Fluid`-shaped object) to develop against. If T02 has not merged, do not import solver internals.
- Must not throw when there is no DOM at import time (create canvases lazily on first draw).

### Backgrounds (`src/backgrounds/index.ts` → `backgroundModule`, one layer at z 0)
- Themes `title`, `zone1`..`zone4` as in art-direction.md. Chosen from `world.level?.bg` (unknown id → `zone1`). Export `drawBackground(r, themeId, t)` too, for menus.
- Static parts cached per theme on an offscreen canvas at 240×(logical height); small animated parts (grid scroll, sun stripes, laser sweep, circuit pulses) drawn per frame cheaply.
- Dim: nothing brighter than ~35% so the plasma and bricks own the screen. Fill the HUD bands too (the logical canvas can be up to 520 tall; `r.height` tells you).

## Acceptance criteria
- [x] Plasma layer draws the dye field smoothly with glow; no allocations per frame
- [x] Five backgrounds, visibly different, in the vaporwave palette
- [x] `tools/plasma.html` shows plasma over each background with a theme switcher and a quality toggle
- [x] build, test, lint pass; committed

## Out of scope
The solver (T02). Sprites (T04).

## Contract changes
None. Nothing outside the Owns paths was touched.

Exports added for other tickets: `drawPlasma(r, fluid)`, `setPlasmaQuality(q)`, `getPlasmaQuality()`, `shadePlasma(fluid, out)` from `src/gfx/plasma`; `drawBackground(r, themeId, t)`, `THEME_IDS`, `resolveThemeId(id)`, `ThemeId` from `src/backgrounds`.
