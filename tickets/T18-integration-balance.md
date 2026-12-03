# T18 — Integration, bots, balance
Status: todo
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
- [ ] Id audit test passes; no unknown sfx/sprite/song warnings during a bot campaign
- [ ] Bots and `npm run balance` report exist; targets met or deviations explained in this ticket
- [ ] Full flow played in a real browser; issues fixed
- [ ] build, test, lint pass; committed

## Contract changes
