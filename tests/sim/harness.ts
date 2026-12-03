import { LEVELS } from '../../src/content/levels';
import { autoAdvance } from '../../src/game/director';
import { createHeadlessGame } from '../../src/game/game';
import type { World } from '../../src/sim/world';
import { createBot, type Bot, type BotId } from './bot';

export const DT = 1 / 60;

export interface LevelRun {
  levelId: string;
  seed: string;
  cleared: boolean;
  /** Seconds of play until the clear, the game over or the timeout. */
  time: number;
  timedOut: boolean;
  livesLost: number;
  ballsLost: number;
  /** Score gained, clear bonus included. */
  score: number;
  stars: number;
  bestCombo: number;
  /** Seconds from "3 destructible bricks left" to the clear; -1 when not cleared. */
  lastThree: number;
  bricksLeft: number;
  /** Seconds the boss lived; -1 when there is none or it survived. */
  bossTime: number;
  capsules: number;
  /** Share of ticks with the jet or intake on. */
  emitShare: number;
  paddleHits: number;
}

export interface RunOptions {
  maxSeconds?: number;
  bot?: Bot;
  onTick?: (w: World) => void;
}

/** One level from a fresh run (3 lives, score 0) with the given bot. */
export function playLevel(
  levelIndex: number,
  botId: BotId,
  seed: string,
  opts: RunOptions = {},
): LevelRun {
  const maxSeconds = opts.maxSeconds ?? 600;
  const game = createHeadlessGame({ levelIndex, seed });
  const w = game.world;
  autoAdvance(w, false);
  const bot = opts.bot ?? createBot(botId, seed);
  const run: LevelRun = {
    levelId: LEVELS[levelIndex]!.id,
    seed,
    cleared: false,
    time: 0,
    timedOut: false,
    livesLost: 0,
    ballsLost: 0,
    score: 0,
    stars: 0,
    bestCombo: 1,
    lastThree: -1,
    bricksLeft: 0,
    bossTime: -1,
    capsules: 0,
    emitShare: 0,
    paddleHits: 0,
  };
  let threeAt = -1;
  let emitTicks = 0;
  let ticks = 0;
  w.events.on('lifeLost', () => run.livesLost++);
  w.events.on('ballLost', () => run.ballsLost++);
  w.events.on('ballPaddle', () => run.paddleHits++);
  w.events.on('capsuleCollected', () => run.capsules++);
  w.events.on('comboChanged', (e) => {
    if (e.combo > run.bestCombo) run.bestCombo = e.combo;
  });
  w.events.on('levelCleared', (e) => {
    run.cleared = true;
    run.stars = e.stars;
  });
  w.events.on('bossDefeated', () => {
    run.bossTime = w.run.levelTime;
  });
  const limit = Math.round(maxSeconds * 60);
  while (ticks < limit && w.phase !== 'clear' && w.phase !== 'over') {
    bot.act(w);
    game.step(DT);
    ticks++;
    if (w.paddle.emit !== 0) emitTicks++;
    if (threeAt < 0 && w.level && w.bricks.remaining <= 3 && w.tick > 2) threeAt = w.run.levelTime;
    else if (threeAt >= 0 && w.bricks.remaining > 3) threeAt = -1;
    opts.onTick?.(w);
  }
  run.time = w.run.levelTime;
  run.timedOut = ticks >= limit;
  run.score = w.run.score;
  run.bricksLeft = w.bricks.remaining;
  run.emitShare = ticks ? emitTicks / ticks : 0;
  if (run.cleared && threeAt >= 0) run.lastThree = run.time - threeAt;
  return run;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

export interface LevelSummary {
  levelId: string;
  bot: BotId;
  runs: number;
  clearRate: number;
  timeouts: number;
  medianTime: number;
  maxTime: number;
  medianLastThree: number;
  meanLivesLost: number;
  medianScore: number;
  starScore: number;
  twoStarRate: number;
  threeStarRate: number;
  medianCombo: number;
  medianBossTime: number;
  emitShare: number;
}

export function summarize(levelIndex: number, bot: BotId, runs: readonly LevelRun[]): LevelSummary {
  const cleared = runs.filter((r) => r.cleared);
  const level = LEVELS[levelIndex]!;
  return {
    levelId: level.id,
    bot,
    runs: runs.length,
    clearRate: cleared.length / runs.length,
    timeouts: runs.filter((r) => r.timedOut).length,
    medianTime: median(cleared.map((r) => r.time)),
    maxTime: Math.max(0, ...cleared.map((r) => r.time)),
    medianLastThree: median(cleared.filter((r) => r.lastThree >= 0).map((r) => r.lastThree)),
    meanLivesLost: runs.reduce((a, r) => a + r.livesLost, 0) / runs.length,
    medianScore: median(cleared.map((r) => r.score)),
    starScore: level.starScore ?? 0,
    twoStarRate: cleared.filter((r) => r.stars >= 2).length / runs.length,
    threeStarRate: cleared.filter((r) => r.stars >= 3).length / runs.length,
    medianCombo: median(runs.map((r) => r.bestCombo)),
    medianBossTime: median(runs.filter((r) => r.bossTime >= 0).map((r) => r.bossTime)),
    emitShare: runs.reduce((a, r) => a + r.emitShare, 0) / runs.length,
  };
}

const f = (v: number, w: number, d = 0): string =>
  (Number.isFinite(v) ? v.toFixed(d) : '-').padStart(w);

export function formatSummaryTable(rows: readonly LevelSummary[]): string {
  const out = [
    'level bot      clear%  t.med  t.max last3  lives  score   star   2*%   3*%  combo  boss  emit%  t/o',
  ];
  for (const r of rows) {
    out.push(
      [
        r.levelId.padEnd(5),
        r.bot.padEnd(8),
        f(r.clearRate * 100, 6),
        f(r.medianTime, 6),
        f(r.maxTime, 6),
        f(r.medianLastThree, 5),
        f(r.meanLivesLost, 6, 1),
        f(r.medianScore, 6),
        f(r.starScore, 6),
        f(r.twoStarRate * 100, 5),
        f(r.threeStarRate * 100, 5),
        f(r.medianCombo, 6),
        f(r.medianBossTime, 5),
        f(r.emitShare * 100, 6),
        f(r.timeouts, 4),
      ].join(' '),
    );
  }
  return out.join('\n');
}
