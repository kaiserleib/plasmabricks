# T07 — Save data and settings
Status: done
Wave: 1 · Depends on: T00 · Blocks: T16

## Goal
Persistent progress and settings behind a small API, stored through `platform.storage`.

## Owns
`src/meta/**`.

## Read first
`../captain-blastroid/src/meta/save.ts`, `schema.ts`, `index.ts` and their tests (versioned schema, validation and repair, debounced writes, corrupt-save backup, change listeners). Port the machinery; the schema here is much smaller.

## Requirements
- Schema v1:
  - `settings`: `musicVolume` 0..1 (default 0.7), `sfxVolume` 0..1 (0.8), `haptics` boolean (true), `stickOpacity` 0..1 (0.5), `stickRadiusScale` (1), `plasmaQuality` `'auto' | 'high' | 'low'` (`'auto'`).
  - `progress`: `unlocked` (number of campaign levels unlocked, starts 1), `levels`: record by level id → `{ best: number; stars: 0|1|2|3; clears: number }`.
  - `stats`: `bricksBroken`, `runs`, `bestCombo`.
- API from `src/meta/index.ts`: `loadSave(): Promise<void>` (call once at boot), `getSave()`, `getSettings()`, `updateSettings(partial)`, `recordLevelResult({ levelId, levelIndex, score, stars })` (keeps the best score and best stars, bumps `unlocked` to `levelIndex + 2` capped at the campaign length passed in or read from `content/levels`), `addStats(partial)`, `onSaveChange(fn)` (fires on load and every change), `resetSave()`, and an in-memory mode for tests and `?save=fresh`-style flags (`useMemorySave(save?)`).
- Validation: anything malformed is repaired to defaults field by field; unknown fields dropped; a corrupt blob is kept under a `.corrupt` key and replaced by defaults.
- Writes are debounced (~300 ms) and flushed on `platform.lifecycle.onPause`.
- Storage key `plasmabricks.save`.
- Thorough unit tests using `MemoryStorage`.

## Acceptance criteria
- [x] API above implemented and tested (defaults, repair, best-of merging, unlock progression, listeners, debounce/flush)
- [x] No DOM access at import time
- [x] build, test, lint pass; committed

## Out of scope
Menus (T16), applying settings to audio/input (T16 wires them).

## Contract changes
None outside `src/meta/**`. Additions to the API the ticket lists, all exported from `src/meta/index.ts`:
- `recordLevelResult` takes an optional `campaignLength` (defaults to `LEVELS.length`) and also bumps the level's `clears`.
- `flushSave(): Promise<void>` writes a pending change now; `resetSaveForTests()` returns to the pre-boot state and clears listeners.
- `addStats` adds `bricksBroken` and `runs`, and keeps the higher `bestCombo`.
- `stickRadiusScale` is clamped to 0.5..2.
- `progress.unlocked` is not capped to the campaign length on load (a build with fewer levels must not erase progress), so readers clamp it to `LEVELS.length`.
