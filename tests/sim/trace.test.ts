import { describe, it } from 'vitest';
import { BRICKS } from '../../src/content/bricks';
import { brickAt } from '../../src/sim/bricks';
import { BRICK_COLS, BRICK_ROWS, type Ball } from '../../src/sim/types';
import type { World } from '../../src/sim/world';
import type { BotId } from './bot';
import { playLevel } from './harness';

// `TRACE=1 LEVEL=9 BOT=tracker SEED=0 npx vitest run tests/sim/trace.test.ts --silent=false`:
// one bot run with a line every `EVERY` seconds and the brick map at the end. For debugging a level.
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

function map(w: World): string {
  let out = '';
  for (let row = 0; row < BRICK_ROWS; row++) {
    let line = '';
    for (let col = 0; col < BRICK_COLS; col++) {
      const def = BRICKS[brickAt(w.bricks, col, row)];
      line += def ? def.ch : '.';
    }
    if (line.replace(/\./g, '')) out += line + '\n';
    else out += '\n';
  }
  return out.replace(/\n+$/, '\n');
}

describe.skipIf(env.TRACE !== '1')('trace one bot run', () => {
  it('runs', { timeout: 600_000 }, () => {
    const every = Number(env.EVERY ?? 20) * 60;
    let tick = 0;
    const run = playLevel(
      Number(env.LEVEL ?? 1) - 1,
      (env.BOT ?? 'tracker') as BotId,
      env.SEED ?? '0',
      {
        maxSeconds: Number(env.MAX ?? 300),
        onTick: (w) => {
          if (++tick % every) return;
          let s = '';
          for (let i = 0; i < w.balls.count; i++) {
            const b = w.balls.items[i] as Ball;
            if (b.active)
              s += ` (${b.x.toFixed(0)},${b.y.toFixed(0)} v ${b.vx.toFixed(0)},${b.vy.toFixed(0)})`;
          }
          console.log(
            `t ${(tick / 60).toFixed(0)} left ${w.bricks.remaining} lives ${w.run.lives} score ${w.run.score}${s}`,
          );
          if (env.MAP === '1') console.log(map(w));
        },
      },
    );
    console.log(JSON.stringify(run));
  });
});
