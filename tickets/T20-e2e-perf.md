# T20 — Browser smoke test and perf
Status: todo
Wave: 4 · Depends on: T18

## Goal
Proof in a real browser that the game boots, plays and performs on phone-sized viewports.

## Owns
`e2e/**`, `src/debug/**`.

## Read first
`../captain-blastroid/e2e/smoke.spec.ts`, `perf.spec.ts`, `src/debug/overlay.ts`.

## Requirements
- `e2e/smoke.spec.ts` (iPhone 13 and Pixel 7 emulation, Chromium): load `/?mute&save=fresh`, tap PLAY via `window.__scene` item rects, serve with a tap, drag the stick left/right/up for 10 s and assert the paddle moved, plasma was emitted (energy dropped or dye present), the ball is in play, at least one brick broke within 30 s (use `?seed=` for stability), no console errors or page errors. Then pause and resume via the HUD button.
- `?debug` overlay (`src/debug/overlay.ts`): FPS, sim ms, render ms, ball/capsule/particle counts; `window.__perf()` returns the last window's stats.
- `e2e/perf.spec.ts`: run level 1 with a scripted jet for 20 s; assert average sim + render time per frame < 8 ms in headless Chromium and report it; fail on any frame > 50 ms after warm-up excluding the first second.
- If perf fails, profile and fix the hot spot (most likely the plasma `ImageData` loop or the solver) or lower default iteration counts in `content/fluid.ts`; make `plasmaQuality: 'auto'` pick low when the measured frame time is high for 2 s.

## Acceptance criteria
- [ ] `npm run e2e` passes locally on both device profiles
- [ ] Perf numbers recorded in this ticket
- [ ] build, test, lint pass; committed

## Contract changes
