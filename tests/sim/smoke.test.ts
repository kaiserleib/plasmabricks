import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/content/levels';
import { createHeadlessGame } from '../../src/game/game';
import type { Ball } from '../../src/sim/types';
import { createBot, landingX } from './bot';
import { DT, playLevel } from './harness';

// Short runs that stay in the default suite; the long ones are `npm run test:sim`
// and `npm run balance`.
describe('bots (short)', () => {
  it('landingX folds a straight path off the side walls', () => {
    const b = { x: 120, y: 100, vx: 0, vy: 100, r: 3 } as Ball;
    expect(landingX(b, 366)).toBeCloseTo(120);
    // 266 px down at 45°: 146 px past x = 120 puts it 29 px beyond the right wall's reach.
    expect(landingX({ ...b, vx: 100 } as Ball, 366)).toBeCloseTo(237 - (120 + 266 - 237));
    expect(landingX({ ...b, vy: -100 } as Ball, 366)).toBe(120);
  });

  it(
    'the tracker keeps the first level going for 30 s without losing a life',
    { timeout: 30_000 },
    () => {
      const run = playLevel(0, 'tracker', 'smoke', { maxSeconds: 30 });
      expect(run.livesLost).toBe(0);
      expect(run.paddleHits).toBeGreaterThan(4);
      expect(LEVELS[0]!.rows.join('').replace(/\./g, '').length - run.bricksLeft).toBeGreaterThan(
        6,
      );
    },
  );

  it(
    'the jetter spends plasma and builds a bigger combo than the tracker',
    { timeout: 30_000 },
    () => {
      const jet = playLevel(0, 'jetter', 'smoke', { maxSeconds: 30 });
      const plain = playLevel(0, 'tracker', 'smoke', { maxSeconds: 30 });
      expect(jet.emitShare).toBeGreaterThan(0.01);
      expect(jet.bestCombo).toBeGreaterThan(plain.bestCombo);
    },
  );

  it('bots are deterministic: the same seed plays the same game', { timeout: 30_000 }, () => {
    const play = (): number => {
      const game = createHeadlessGame({ levelIndex: 2, seed: 'same' });
      const bot = createBot('sloppy', 'same');
      for (let i = 0; i < 60 * 10; i++) {
        bot.act(game.world);
        game.step(DT);
      }
      return game.world.run.score * 1000 + game.world.paddle.x;
    };
    expect(play()).toBe(play());
  });
});
