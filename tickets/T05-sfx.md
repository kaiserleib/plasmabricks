# T05 — Sound effects
Status: todo
Wave: 1 · Depends on: T00 · Blocks: T18

## Goal
All game sound effects as procedural presets, plus pitch support and the continuous plasma whoosh.

## Owns
`src/audio/presets.ts`, `src/audio/presets.test.ts`, `src/audio/sfx.ts`, `src/audio/jet.ts` (new), `src/audio/index.ts`, `tools/audio.html`, `tools/audio.ts`. Do **not** touch `src/audio/songs/`, `music.ts`, `song.ts` (T06).

## Read first
`src/audio/` as it stands; `../captain-blastroid/src/audio/presets.ts` for a large library of well-tuned presets to learn from, and `../captain-blastroid/tools/audio.*` for the audition page.

## Requirements
- Presets for exactly these ids (this list is the contract other tickets emit): `ui_move ui_confirm ui_back serve paddle_hit wall_hit brick_hit brick_break steel_hit cell_burst bomb prism capsule_drop capsule_get effect_end extra_life ball_lost life_lost barrier_save energy_empty bumper combo_max level_clear game_over boss_hit boss_attack boss_down`.
- Character: soft-edged, synthy, tuned (pick notes from A minor pentatonic so they sit over the house tracks). `brick_break` is a short pluck; `bomb` and `boss_down` have weight; `level_clear` is a rising arpeggio; `ball_lost` falls.
- **Pitch:** the `sfx` event now carries optional `pitch` (frequency multiplier). Thread it through `play`/`playAt` and `attachAudio`. Callers will send `brick_break` with pitch stepping up a pentatonic scale with the combo.
- **Jet whoosh** (`jet.ts`): a continuous filtered-noise voice driven by `plasmaChanged { emit }`: silent at 0, band-pass sweeping up with |emit| for the jet, a lower, hollower tone for intake. Smooth gain ramps (no clicks), stops on pause/suspend, starts lazily after audio unlock. `attachAudio` subscribes it and its unsubscribe silences it.
- Voice limits in `SFX_LIMITS` for the chatty ones (`brick_break`, `brick_hit`, `wall_hit`, `paddle_hit`).
- `tools/audio.html`: a button per preset, a pitch slider, and a throttle slider for the jet.
- Tests: preset ids match the contract list exactly; every preset is short (< 1.5 s) and under a peak volume ceiling; pitch scales frequencies.

## Acceptance criteria
- [ ] All ids present; test enforces the list
- [ ] Pitch works end to end from an `sfx` event
- [ ] Jet whoosh follows the throttle without clicks
- [ ] build, test, lint pass; committed

## Contract changes
