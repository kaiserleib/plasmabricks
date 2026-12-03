# T18 — Integration, bots, balance
Status: done
Wave: 4 · Depends on: wave 3 · Blocks: T19, T20

## Goal
Make it one good game. Play it, find what's broken or dull between modules, fix it, and tune the numbers with a bot.

## Owns
Everything, with judgment: prefer changing `src/content/**` numbers; fix bugs wherever they are; keep contracts additive. New: `tests/sim/**` (bots).

## Read first
All ticket files' "Contract changes" and follow-up notes; `../captain-blastroid/tests/sim/` for the bot and balance-report pattern.

## Requirements
- **Audit the event wiring:** every event in `GameEvents` has an emitter and, where it matters, a listener; every sfx id emitted exists in `presets.ts` and every preset is emitted somewhere; every sprite id drawn exists; every song id requested exists. Add a test for the id checks.
- **Bots** (`tests/sim/bot.ts`), headless, driving `world.input`:
  - `tracker`: keeps the paddle under the lowest descending ball's predicted landing x, serves, never emits.
  - `jetter`: tracker plus plasma: jets when the ball is low and descending fast or far from the paddle (to buy time), intakes when the ball is going to miss, saves energy otherwise.
  - `sloppy`: tracker with reaction delay and aim error, to estimate a casual player.
- **Balance targets** (run every level with several seeds; print a report under `npm run balance`, a new script): `jetter` clears every level without game over in ≥ 80% of seeds; `sloppy` clears zone 1 mostly and struggles in zone 4; median clear time 60–180 s per level, cores 90–240 s; no level where the last brick takes forever (if the median time for the last 3 bricks exceeds 30 s, add help: e.g. after 20 s without a brick break the ball gets a mild homing bias toward the nearest brick through a gentle current, or tune anti-stall). Tune ball speed, drag, jet force, energy, capsule rates, boss hp, star scores in `content/`.
- **The plasma must matter:** measure with the bot that a full jet under a descending ball changes its landing by a meaningful margin (e.g. turns a miss 30 px wide into a save); if not, raise coupling. Equally it must not make the game trivial: `jetter` should still lose balls sometimes.
- **Play it in the browser** (Chrome tools or Playwright screenshots): full flow from title to a cleared level, a core fight, game over. Fix visual stacking (plasma under bricks, HUD bands), unreadable contrast, missing feedback, audio levels. Check a 390×844 phone viewport and a desktop window.
- **Perf:** with `?debug` or a Playwright trace, frame time comfortably under 16 ms on desktop with full plasma; note anything suspicious for T20.
- Add a short `README.md` (what it is, how to run, controls).

## Acceptance criteria
- [x] Id audit test passes (`tests/ids.test.ts`, static: the headless campaign has no audio or sprites to warn); no console errors or warnings in any browser run
- [x] Bots and `npm run balance` report exist; targets met or deviations explained in this ticket
- [x] Full flow played in a real browser (Playwright Chromium, 390×844 touch and 1280×800); issues fixed
- [x] build, test, lint, e2e pass; committed

## What was wrong and what was done

**Bugs**
- **The jet could not turn a falling ball.** The speed band's hard lower clamp restored the ball's speed along its current direction every tick, so a headwind could only rotate the ball sideways, never stop and reverse it. The floor is now soft (a braked ball may go slow and turn; it is back at 0.7× within half a second, and regains base speed at `BALL.relaxUp`). On top of the fluid, a ball in the cone above the nozzle gets a direct lift (`BALL.jetLift`), because the incompressible solver's impulsively started jet diverges above the nozzle and shoved the ball sideways out of its own updraft.
- **Levels could not be finished.** 4-3 FIRE WALL timed out for every bot, 2-4 TIDAL GATE and 4-1 for most tracker runs: a ball under a steel deck bounced straight up and down forever. Fixed with seek steering (below), wider gates on 2-4, and a reworked 4-3.
- **Cores needed every brick too**, which doubled the length of core levels after the fight was over. Killing the core now clears the level: remaining bricks blow up with it (and score), plus `TUNING.bossBonus`.
- Clear and game-over stings played twice (overlay and director both asked); the overlays no longer ask.
- A level's saved best was the run total, not the level's score; results always said "SCORE". Now per-level (`levelTotal`), with RUN TOTAL and STARS rows on the victory screen.
- The `?levels=N` stand-in campaign from T16 is gone; menus use the real 20 levels.
- A caught ball stayed stuck forever when the catch effect ran out; it is now let go.
- The jet whoosh did not resume when a throttle was held across a level start.
- With a mouse, a pointer resting anywhere below mid-field ran the intake all the time. There is now a neutral band (jet above y = 270, full at 170; intake only below the paddle line). `docs/design.md` updated.
- Core sprites were missing from the art contract test; added.

**Seek steering (the "no level drags" help).** After `BALL.seek.after` (5 s) without damaging anything (2.5 s with ten bricks or fewer left), a rising ball bends toward the nearest breakable brick with no steel between it and the ball; if every brick is behind steel it heads for an opening that has the nearest one in view; once a core has taken a hit, it goes for the core. Steel hits do not reset the timer.

**Tuning**
- Ball speed 150–215 → 175–232 px/s across the campaign. `PADDLE.intake.accel` 5200 → 3500 (it was a tractor beam).
- Star score: `TUNING.starScoreFactor` 1.6 → 5, plus `coreStarBonus` 3000 on core levels. Before, every clear earned the second star; now a run that bounces everything off the paddle does not, and a run that keeps the combo up with the jet does.
- Mainframe hp 24 → 18, and its four batteries are no longer behind steel posts.
- Layouts: 1-4 lost its outer ring (68 → 52 bricks), 2-2 its top row, 2-4 has wider gates, 4-3 has wider gaps, an open top deck and a flue up the right wall.

## Balance report

`npm run balance`, 5 seeds per cell, 600 s cap. `t.med` = median clear time, `last3` = median time for the last three bricks, `lives` = mean lives lost, `2*%`/`3*%` = share of runs with at least two / three stars, `t/o` = runs that hit the cap.

```
level bot      clear%  t.med  t.max last3  lives  score   star   2*%   3*%  combo  boss  emit%  t/o
1-1   tracker     100    134    139    12    0.0   1750   2300   100     0      6     -      0    0
1-1   jetter      100    189    213    12    0.0   7010   2300   100   100     16     -      3    0
1-1   sloppy      100     96    160    13    0.2   2480   2300    80    20     11     -      0    0
1-2   tracker     100    106    114    13    0.0   1640   2300   100     0      7     -      0    0
1-2   jetter      100    152    193    22    0.0   6780   2300   100   100     16     -      4    0
1-2   sloppy      100    124    142    17    0.2   1980   2300    80     0     13     -      0    0
1-3   tracker     100    156    187    23    0.0   2295   3600   100     0      9     -      0    0
1-3   jetter      100    142    198    13    0.0   9545   3600   100   100     16     -      3    0
1-3   sloppy      100    137    191    18    0.8   3070   3600    40     0     14     -      0    0
1-4   tracker     100    188    238    20    0.0   2000   3700   100     0      6     -      0    0
1-4   jetter      100    250    272    22    0.0   9855   3700   100   100     16     -      3    0
1-4   sloppy       80    225    257    19    1.0   1753   3700    60     0      5     -      0    0
1-5   tracker     100    100    159     0    0.0   4475   6300   100     0     14   100      0    0
1-5   jetter      100    128    169     0    0.0  12775   6300   100   100     16   128      3    0
1-5   sloppy      100    127    193     0    0.0   5180   6300   100     0     16   127      0    0
2-1   tracker     100    207    228    19    0.0   2665   4050   100     0     10     -      0    0
2-1   jetter      100    163    210    17    0.0  12665   4050   100   100     16     -      4    0
2-1   sloppy       80    207    215    19    1.4   2298   4050    20     0      9     -      0    0
2-2   tracker     100    161    246    20    0.0   2705   3050   100     0     11     -      0    0
2-2   jetter      100    196    260    21    0.0   7925   3050   100   100     16     -      4    0
2-2   sloppy      100    180    195    14    0.6   2420   3050    40     0     10     -      0    0
2-3   tracker     100    133    249    21    0.0   2655   3300   100    20     12     -      0    0
2-3   jetter      100    244    262    27    0.0   8890   3300   100   100     16     -      4    0
2-3   sloppy      100    191    242    41    1.0   2360   3300    40     0      9     -      0    0
2-4   tracker     100    147    342    12    0.0   3450   3600   100    20     16     -      0    0
2-4   jetter      100    185    281    16    0.0   9610   3600   100   100     16     -      4    0
2-4   sloppy      100    204    264    13    1.0   2630   3600    20    20     11     -      0    0
2-5   tracker     100    148    182     0    0.0   4945   6750   100    20     16   148      0    0
2-5   jetter      100    143    183     0    0.0  12620   6750   100   100     16   143      3    0
2-5   sloppy      100    158    198     0    1.0   4305   6750    40     0     12   158      0    0
3-1   tracker     100    116    166     9    0.0   2320   2800   100    20     12     -      0    0
3-1   jetter      100    181    214    13    0.0   7550   2800   100   100     16     -      5    0
3-1   sloppy      100    139    172     6    0.0   2080   2800   100     0      8     -      0    0
3-2   tracker     100    107    126     9    0.0   6725   5150   100    80     16     -      0    0
3-2   jetter      100    147    218     4    0.0  14830   5150   100   100     16     -      5    0
3-2   sloppy      100    123    172     0    0.4   5625   5150    60    40     16     -      0    0
3-3   tracker     100    109    176    10    0.0   2645   4000   100     0      8     -      0    0
3-3   jetter      100    128    174     9    0.0  10920   4000   100   100     16     -      7    0
3-3   sloppy      100    135    153    14    1.2   2995   4000    40     0     12     -      0    0
3-4   tracker     100     83     95     5    0.0   3080   3650   100    20     11     -      0    0
3-4   jetter      100     91    112     7    0.0   9595   3650   100   100     16     -      4    0
3-4   sloppy      100     99    124    12    0.2   3100   3650   100     0     11     -      0    0
3-5   tracker     100    139    169    42    0.0   4155   7400   100     0      8   139      0    0
3-5   jetter      100    129    237    24    0.0  12265   7400   100   100     16   129      6    0
3-5   sloppy      100    144    202    11    0.4   4490   7400    60     0     12   144      0    0
4-1   tracker     100    196    217    16    0.0   3270   3650   100    20     13     -      0    0
4-1   jetter      100    207    319    15    0.0  10040   3650   100   100     16     -      5    0
4-1   sloppy      100    198    270    11    0.6   3190   3650    60     0     15     -      0    0
4-2   tracker     100    145    219    17    0.0   4410   4300   100    40     16     -      0    0
4-2   jetter      100    160    216    14    0.0  11075   4300   100   100     16     -      4    0
4-2   sloppy      100    166    230    25    0.4   5110   4300   100    40     16     -      0    0
4-3   tracker     100    131    212    18    0.0   5443   4150   100    50     16     -      0    0
4-3   jetter       88    153    386     9    0.1  10525   4150    88    75     16     -      5    1
4-3   sloppy       88    121    169     6    0.8   5585   4150    75    25     16     -      0    0
4-4   tracker     100    201    236    13    0.0   4535   5100   100    20     15     -      0    0
4-4   jetter       80    252    306    18    0.6  10048   5100    80    80     16     -      6    0
4-4   sloppy      100    251    287    23    1.2   3705   5100    20     0     12     -      0    0
4-5   tracker     100    230    310     0    0.0   4785   7550   100     0     11   230      0    0
4-5   jetter      100    253    386     0    0.0  13000   7550   100   100     16   253      4    0
4-5   sloppy      100    191    242     0    1.0   7360   7550    40     0     16   191      0    0
```

`npm run test:sim` (5.5 minutes) passes on the final code: the jetter clears each of the 20 levels inside 480 s with no ball ever inside a brick, a collider or a wall, and one continuous run from 1-1 ends in victory with score and lives carried through.

Against the targets:
- **Jetter clears ≥ 80% of seeds on every level: met.** 100% everywhere except 4-3 (88%, one of eight seeds ran into the 600 s cap with bricks left in a steel pocket) and 4-4 (80%, one game over).
- **Median clear time 60–180 s: mostly met for the tracker, not for the jetter.** Tracker medians are 83–207 s; over 180 s are 1-4 (188), 2-1 (207), 4-1 (196) and 4-4 (201). Jetter medians run to 250 s (1-4, 2-3, 4-4): the bot's jet sends the ball straight back up the column it came down, which keeps the combo but clears slowly. Before this ticket the same levels took 130–430 s and several never finished. Not tuned further: the remaining lever is fewer bricks, and I stopped at four layouts.
- **Cores 90–240 s: met** for 1-5, 2-5, 3-5 (100–158 s); 4-5 is 191–253 s (was 380–500 s).
- **Last three bricks ≤ 30 s: met** except 2-3 with the sloppy bot (41 s) and 3-5 with the tracker (42 s; on a core level this is the end of the fight, not a brick hunt). Was 20–89 s before seek steering.
- **Sloppy clears zone 1 mostly: met (80–100%). Struggles in zone 4: not met.** It clears 88–100% of zone 4 too, losing 0.4–1.2 lives a level against 0.0–1.0 in zone 1. `sloppy` is a 0.2 s reaction delay with a 7 px aim spread; with the earlier, clumsier setting (0.23 s, 13 px, and the slower ball) it cleared 0–67% everywhere, so the result is sensitive to the calibration and I would not read much into it. The honest summary is that the difficulty curve is gentle: speed is the only thing that ramps steadily.
- **Stars:** the tracker almost never reaches the star score (0–20% three stars; 3-2 is the exception, its bombs chain), the jetter almost always does.
- 4-3 was swept with 8 seeds after its last layout change; every other row is 5 seeds. All rows are from the final code.

**The plasma matters** (`tests/plasma.test.ts`, in the default run): a full jet stops and turns a ball falling at 150 px/s anywhere over the paddle before it touches, also when started 0.9 s late; half throttle is a visibly weaker updraft; the intake saves balls that would miss by 25, 40 and 55 px and does not save one 80 px out. The jetter still loses balls (see `lives`), and holds a ×16 combo where the tracker reaches ×6–16.

## Browser pass

Playwright Chromium against the dev server, phone (390×844, touch, DPR 2) and desktop (1280×800): title → play → clear → results → next (score and lives carry) → pause/resume → restart → game over → retry → quit → level select (unlock and best shown) → settings (also from pause) → campaign complete screen. All four cores, every device kind, all capsule effects, the touch stick (tap serves, drag moves, up jets, down intakes). No console errors or warnings in any run. Plasma is clipped to the playfield, HUD bands and overlay HUD are readable, boss bars and toasts do not collide with anything.

Not verified: sound (headless browser, checked by reading the wiring only), real-device touch feel, and real frame rate (see below).

## Perf note for T20

- Headless sim: about 1 ms per tick on this machine, fluid included.
- Browser (headless Chromium, no GPU, so only the JavaScript time means anything): time inside the frame callback with a full jet running on 4-3 was 8.4 ms median / 9.6 ms p95 at 1280×800 and 7.0 ms median / 23 ms p95 on the 390×844 DPR 2 viewport (the p95 there is catch-up frames running several ticks). Under 16 ms on a desktop, but most of it is drawing, not simulation, and a phone is several times slower than this machine: **phone frame time is the thing to measure first.** The frame rate itself was 10–30 fps in headless Chromium, which is its software compositor scaling the canvas and says nothing about a real browser.
- Suspects, in order: the plasma layer's upscale and blit; full-canvas scaling at DPR 2; the seek steering's line-of-sight scan (dry spells only, a few thousand lattice reads per ball per tick, no allocation).

## Known issues, by how much a player will notice

1. Frame rate on a real phone is unmeasured (see the perf note).
1. Difficulty ramps gently: the casual-player bot clears zone 4 about as often as zone 1 (it just loses a few more lives). Zone 4 is not the wall the brief asked for.
1. 4-3 FIRE WALL can still stall: one jetter run in eight ended with bricks in a steel pocket the ball did not find in ten minutes. A player can aim for it; the bot could not.
2. Some levels still run over three minutes for the jetter bot (see table); the bot's habit of jetting the ball straight back up the column it came down is slower than a person aiming.
3. Seek steering is visible as a curve in the ball's path after a five-second drought. It reads as the plasma carrying the ball, but it is assistance.
4. When a core dies, the popups of all its remaining bricks appear at once across the top of the field.
5. The intake's reach shrinks as the ball gets faster in later zones (same force, less time).

## Contract changes
Additive:
- `src/game/director`: `levelTotal(w)` (score earned on this level, bonuses included).
- `TUNING.bossBonus`, `TUNING.coreStarBonus`; `BALL.jetLift`, `BALL.minRecover`, `BALL.relaxUp`, `BALL.seek`.
- `ResultsData.runScore` (`src/scenes/flow.ts`).
- Scripts: `npm run balance`, `npm run probe`, `npm run test:sim`.
- Rule change: on a core level, `bossDefeated` clears the level (the director destroys the remaining bricks with cause `'script'`).

Removed (dev-only, from T16): `standInCampaign`, `setCampaignOverride` and the `?levels=N` flag.
