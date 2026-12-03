import { afterAll, describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/content/levels';
import { BOT_IDS, type BotId } from './bot';
import { formatSummaryTable, playLevel, summarize, type LevelSummary } from './harness';

// `npm run balance` (BALANCE=1) prints one line per level and bot. RUNS=<n> seeds
// per cell (default 10), BOTS=tracker,jetter,sloppy, LEVEL=<id>[,<id>] or `all`,
// SEEDS=<prefix> swaps the seed set. Skipped in the default test run.
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const BALANCE = env.BALANCE === '1';
const RUNS = Number(env.RUNS ?? 10);
const BOTS = (env.BOTS ?? BOT_IDS.join(',')).split(',').map((s) => s.trim()) as BotId[];
const LEVEL = env.LEVEL ?? 'all';
const PREFIX = env.SEEDS ?? 'bal';
// ZONE=<n> keeps one zone, so four shells can share the work.
const ZONE = env.ZONE ? Number(env.ZONE) : 0;

describe.skipIf(!BALANCE)('balance report', () => {
  const rows: LevelSummary[] = [];
  LEVELS.forEach((level, index) => {
    if (LEVEL !== 'all' && !LEVEL.split(',').includes(level.id)) return;
    if (ZONE && level.zone !== ZONE) return;
    for (const bot of BOTS) {
      it(`${level.id} ${bot}`, { timeout: 1_800_000 }, () => {
        const runs = [];
        for (let i = 0; i < RUNS; i++) runs.push(playLevel(index, bot, `${PREFIX}${i}`));
        rows.push(summarize(index, bot, runs));
        expect(runs.length).toBe(RUNS);
      });
    }
  });
  afterAll(() => {
    console.log('\n' + formatSummaryTable(rows) + '\n');
  });
});
