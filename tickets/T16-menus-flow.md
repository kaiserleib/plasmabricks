# T16 — Menus and game flow
Status: done
Wave: 3 · Depends on: T07, wave 2 · Blocks: T18

## Goal
Everything around the game: title, level select, settings, pause, level-clear and game-over screens, and the wiring that makes it one app.

## Owns
`src/ui/**`, `src/scenes/**`, `src/main.ts`, `index.html`.

## Read first
`../captain-blastroid/src/ui/` (menu.ts, menuScene.ts, draw.ts, keys.ts, settings.ts, logo.ts) and `src/scenes/` (TitleScene, SectorSelectScene, PauseOverlay, SettingsOverlay, ResultsScene, flow.ts), and its `main.ts`. Port the menu framework (pointer + keyboard navigation, min hit sizes, `window.__scene` test hook); restyle it neon.

## Requirements
- **Boot:** `await loadSave()`, apply settings (volumes via audio's `setVolume`, haptics flag, stick settings provider, plasma quality), go to Title.
- **Title:** animated `title` background, the logo ("PLASMA" chrome with pink→cyan gradient, "BRICKS" outlined neon; build it in code), items: PLAY (starts the furthest unlocked level, capped at the last), LEVELS, SETTINGS. Plays song `title`. A slow fake plasma drift behind the logo is a bonus (you may run a real `Fluid` with scripted forces and draw it with the plasma layer's exported draw function if it exposes one).
- **Level select:** four zone pages (swipe or arrows; zone name and palette accent), five level tiles each showing number, name, stars, best score, or a lock. Tap to play.
- **GameScene:** owns the `Game` (keep `createGame`, `attachAudio`), forwards pointers, and handles: pause requests (`pauseRequested` event, HUD pause button via `hudPauseHit`, Esc/P, page hidden) → PauseOverlay (Resume / Restart / Settings / Quit); `levelCleared` → after 1.2 s a results overlay (level name, score, stars animating in, best score, NEXT / RETRY / MENU), saving via `recordLevelResult` and `addStats`; NEXT calls `startLevel(world, index + 1)` (keeps score and lives); final level → a victory screen ("CAMPAIGN COMPLETE", total score) then Title. `runOver { victory: false }` → game-over overlay (RETRY restarts the level with fresh lives and score 0 / MENU).
- While an overlay is up the sim is paused (audio: `suspendAudio`/`resumeAudio` for pause; music keeps playing on results).
- **Settings overlay** (from Title and Pause): music volume, sfx volume (5 steps each), haptics on/off, stick opacity, plasma quality auto/high/low, and RESET PROGRESS with a confirm step.
- `main.ts`: display, renderer, input (`attachInput`, `input.onPointer` → scenes, `input.onUi` → top scene), `setHudViewport` on resize, min tap size, hitstop sink, lifecycle pause, audio install, `import './art'`, dev hooks `window.__scene` (name, menu items with rects, `world()`), debug flags `?level=N` (start straight in level N, 1-based) and `?save=fresh|all` (in-memory save; `all` = everything unlocked with 3 stars).
- Every menu works by touch, mouse and keyboard (arrows + Enter/Space, Esc = back).

## Tests
Menu navigation and hit-testing logic; flow decisions as pure functions (what PLAY starts, what NEXT does on the last level); results math (new best, stars merge).

## Acceptance criteria
- [x] Title → play → clear → next, pause, game over → retry, level select, settings all work in the browser; you played through them (driven with Playwright by touch, mouse and keys; `levelCleared` / `runOver` emitted by hand because the director is still a placeholder)
- [x] Progress persists across reloads
- [x] build, test, lint pass; committed

## Contract changes
No changes to the CONTRACT files or `GameEvents`. Two small additive edits outside the Owns paths:
- `e2e/smoke.spec.ts`: the app now boots to `TitleScene` instead of `GameScene`.
- `tools/sections/menus.ts`: gallery section drawing the title, level select and settings screens.

## Notes for T18
- Dev URL flags are parsed in `main.ts` (not `debug/flags.ts`): `?level=N`, `?save=fresh|all`, and `?levels=N`, which swaps a stand-in campaign of N levels into the menus. Delete `?levels` and `standInCampaign` once the 20 levels exist.
- The flow was checked against the placeholder director by emitting `levelCleared` and `runOver` by hand. Replay it with T15's director.
- The results and game-over overlays call `playSong('clear')` / `playSong('gameover')` themselves (a no-op if that sting is already playing).
- RETRY (results, game over) and RESTART (pause) rebuild the game: fresh lives, score 0, same level.
