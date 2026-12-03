import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/content/levels';
import { autoAdvance } from '../../src/game/director';
import { createHeadlessGame } from '../../src/game/game';
import { brickAt, colAt, rowAt } from '../../src/sim/bricks';
import { WORLD_W, type Ball, type Collider } from '../../src/sim/types';
import type { World } from '../../src/sim/world';
import { createBot } from './bot';
import { DT, playLevel } from './harness';

// `npm run test:sim` (SIM=1): slow whole-game runs. Skipped in the default test run.
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const SIM = env.SIM === '1';

/** How deep the ball's center sits inside an active collider, px (0 = not inside). */
function depthInCollider(b: Ball, c: Collider): number {
  if (!c.active) return 0;
  if (c.shape === 'circle') return Math.max(0, c.r - Math.hypot(b.x - c.x, b.y - c.y));
  const dx = c.hw - Math.abs(b.x - c.x);
  const dy = c.hh - Math.abs(b.y - c.y);
  return dx > 0 && dy > 0 ? Math.min(dx, dy) : 0;
}

function checkBalls(w: World, label: string): void {
  for (let i = 0; i < w.balls.count; i++) {
    const b = w.balls.items[i] as Ball;
    if (!b.active) continue;
    if (!Number.isFinite(b.x + b.y + b.vx + b.vy)) throw new Error(`${label}: ball is NaN`);
    if (b.x < b.r - 0.01 || b.x > WORLD_W - b.r + 0.01 || b.y < b.r - 0.01)
      throw new Error(`${label}: ball outside the walls at ${b.x}, ${b.y}`);
    if (b.stuck) continue;
    if (brickAt(w.bricks, colAt(b.x), rowAt(b.y)) !== 0)
      throw new Error(`${label}: ball center inside a brick at ${b.x}, ${b.y}`);
    for (const c of w.colliders) {
      // A body that moved onto the ball this tick is resolved on the ball's next step.
      if (depthInCollider(b, c) > 3)
        throw new Error(`${label}: ball inside a collider at ${b.x}, ${b.y}`);
    }
  }
}

describe.skipIf(!SIM)('every level, played by a bot', () => {
  LEVELS.forEach((level, index) => {
    it(
      `${level.id} ${level.name}: the jetter clears it and no ball ends up inside anything`,
      {
        timeout: 600_000,
      },
      () => {
        const run = playLevel(index, 'jetter', 'sim', {
          maxSeconds: 480,
          onTick: (w) => checkBalls(w, `${level.id} t=${w.run.levelTime.toFixed(1)}`),
        });
        expect(run.timedOut, 'timed out').toBe(false);
        expect(run.cleared, `lives lost ${run.livesLost}, bricks left ${run.bricksLeft}`).toBe(
          true,
        );
      },
    );
  });

  it(
    'a whole campaign in one run: score and lives carry over, and it ends in victory',
    {
      timeout: 1_800_000,
    },
    () => {
      const game = createHeadlessGame({ levelIndex: 0, seed: 'campaign' });
      const w = game.world;
      autoAdvance(w, true);
      const bot = createBot('jetter', 'campaign');
      const cleared: number[] = [];
      let victory = false;
      let over = false;
      w.events.on('levelCleared', (e) => cleared.push(e.levelIndex));
      w.events.on('runOver', (e) => {
        over = true;
        victory = e.victory;
      });
      // A bot that runs out of lives gets them back: this is about the flow, not the skill.
      w.events.on('lifeLost', () => {
        if (w.run.lives < 2) w.run.lives = 2;
      });
      for (let i = 0; i < 60 * 60 * 90 && !over; i++) {
        bot.act(w);
        game.step(DT);
      }
      expect(cleared).toEqual(LEVELS.map((_, i) => i));
      expect(victory).toBe(true);
      expect(w.run.score).toBeGreaterThan(50_000);
    },
  );
});
