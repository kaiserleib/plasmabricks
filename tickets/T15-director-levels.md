# T15 — Director, rules and the 20 levels
Status: done
Wave: 3 · Depends on: wave 2 · Blocks: T18

## Goal
The rules of a run (score, combo, lives, serve, clear, game over) and the whole campaign: 20 hand-designed levels in 4 zones.

## Owns
`src/game/director/**`, `src/content/levels/**`, `src/content/tuning.ts`, `tools/levels.html`, `tools/levels.ts`.

## Requirements
### Director (`directorModule`; keep exporting `startLevel(w, levelIndex)`)
- First tick: `startLevel(w, run.levelIndex)`. `startLevel` keeps doing what the placeholder does (reset level state, load bricks, clear colliders/balls/capsules/fluid, set `world.level`, emit `levelStarted` then `songRequested`, spawn a stuck ball, `phase = 'serve'`). Core levels use song `core`.
- `ballServed` → `phase = 'play'`. Count `run.levelTime` during play.
- **Score and combo:** on `brickDestroyed`: `delta = BRICKS[type].score × combo`; add; emit `scoreChanged { score, delta, x, y, combo }`; then `combo = min(combo + 1, TUNING.maxCombo)`, emit `comboChanged`; emit sfx `brick_break` with `pitch` climbing an A-minor pentatonic scale by combo (wrap after two octaves) and `combo_max` once on reaching the cap. On `ballPaddle`: combo → 1 (emit `comboChanged` if it changed). `capsuleCollected`: +50.
- **Lives:** `ballLost` with `left === 0` during play: `lives--`, `livesLostThisLevel++`, emit `lifeLost`, sfx `life_lost`; if lives remain → `phase = 'serve'`, new stuck ball after 0.8 s; else `phase = 'over'`, emit `runOver { victory: false }`, sfx `game_over`, song `gameover`.
- **Clear:** when `bricks.remaining === 0` and no boss is alive (track `bossSpawned`/`bossDefeated`): `phase = 'clear'`, release balls and capsules, award the clear bonus (500 + 100 × lives), compute stars (1; +1 if score gained this level ≥ `level.starScore`; +1 if `livesLostThisLevel === 0`), emit `levelCleared`, sfx `level_clear`, song `clear`. If it was the last level also emit `runOver { victory: true }`. The director does **not** auto-advance: the scene (T16) calls `startLevel(w, next)`. For headless runs export `autoAdvance(w, on)` that makes the director call `startLevel` itself 1 s after a clear.
- Safety: if during play there are no balls and none stuck for 2 s (should not happen), serve a new one.

### Levels
- `src/content/levels/zone1.ts` … `zone4.ts`, five levels each, assembled in `index.ts` as `LEVELS` (ids `1-1` … `4-5`, evocative two-word neon names). Follow design.md's zone table: what each zone introduces, the mood, and a difficulty curve (ball speed 150 → 215, more steel and multi-hp bricks later, capsule rate easing down from 0.14 to 0.09).
- Level 5 of each zone sets `boss` to `sunspot`, `undertow`, `strobe`, `mainframe` and leaves the middle of the field open for it (rows 3–7, columns 3–8 empty), with brick formations around.
- Layouts should be **pictures and patterns** (sunset, palm, wave, diamond, equalizer bars, skyline, circuit…), symmetric where it helps, and designed around the plasma: steel channels that funnel a jet, pockets where a vortex traps the ball, plasma cells placed where their burst opens a lane, vents that carry the ball across. Leave at least 110 px of open space above the paddle. Every level must be clearable (no destructible brick sealed behind steel with no ball-width gap: 8 px minimum).
- `starScore` per level ≈ 1.6 × the sum of brick scores (a decent combo run).
- `tools/levels.html`: thumbnails of all 20 layouts with devices marked, for review.

## Tests
Level validation over `LEVELS`: 20 levels, ids unique, rows ≤ 18 × 12 chars, only known brick chars, ≥ 20 destructible bricks, devices inside the field, reachability flood-fill from the paddle area through empty cells reaches a neighbour of every destructible brick, boss levels keep the middle open. Rules: scoring with combo, combo reset on paddle, life loss, game over, clear with stars, victory on the last level, `autoAdvance`.

## Acceptance criteria
- [x] Rules implemented with tests
- [x] 20 validated levels with distinct character
- [x] build, test, lint pass; committed

## Out of scope
Boss behavior (T17), menus (T16), balance by bot (T18).

## Contract changes
None to the CONTRACT files or `GameEvents`. Additive only, inside Owns:
- `src/content/tuning.ts`: new `TUNING` keys `capsuleScore`, `clearBonus`, `clearBonusPerLife`, `serveDelay`, `autoAdvanceDelay`, `noBallTimeout`, `starScoreFactor`.
- `src/content/levels/index.ts` also exports `MAINFRAME_BATTERIES` (the four `P` cells of 4-5, from `zone4.ts`). New `build.ts` (`defineLevel`, `brickScoreSum`, `cellsOf`).
- `src/game/director` exports `startLevel`, `autoAdvance(w, on)` and `levelScore(w)` (score gained on the current level, without the clear bonus).

## Notes on rules the ticket left open
- Stars are judged on the score gained in the level **before** the clear bonus; `levelCleared.score` is the run total including the bonus.
- The clear bonus and capsule points go out as `scoreChanged` with `combo: 1` (the bonus at the field center).
- Losing a life resets the combo. A clear is also detected in `serve` (last brick and last ball in the same tick).
- `startLevel` on a world whose phase is `over` starts a fresh run (full lives, score 0).
- `autoAdvance` stops after the last level (the run is won).
- The reachability test treats every non-steel cell as passable and does not use the strip above row 0.
