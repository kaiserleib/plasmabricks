import { BRICKS } from '../../src/content/bricks';
import { PADDLE } from '../../src/content/paddle';
import { createRng, type Rng } from '../../src/engine/rng';
import { brickCenterX } from '../../src/sim/bricks';
import { BRICK_COLS, BRICK_ROWS, WORLD_W, type Ball } from '../../src/sim/types';
import type { World } from '../../src/sim/world';

/** A scripted player: writes `world.input` once per tick, before the systems run. */
export interface Bot {
  readonly name: string;
  act(w: World): void;
}

export type BotId = 'tracker' | 'jetter' | 'sloppy';
export const BOT_IDS: readonly BotId[] = ['tracker', 'jetter', 'sloppy'];

interface Skill {
  /** Ticks between seeing the ball and acting on it. */
  delay: number;
  /** px, spread of the landing estimate; redrawn on every descent. */
  aimError: number;
  /** Uses the jet and the intake. */
  plasma: boolean;
}

const SKILLS: Record<BotId, Skill> = {
  tracker: { delay: 0, aimError: 0, plasma: false },
  jetter: { delay: 0, aimError: 0, plasma: true },
  sloppy: { delay: 14, aimError: 13, plasma: false },
};

/** Where a ball moving in a straight line crosses `y`, folded off the side walls. */
export function landingX(b: Ball, y: number): number {
  if (b.vy <= 0) return b.x;
  const t = (y - b.y) / b.vy;
  const span = WORLD_W - 2 * b.r;
  let x = (((b.x + b.vx * t - b.r) % (2 * span)) + 2 * span) % (2 * span);
  if (x > span) x = 2 * span - x;
  return x + b.r;
}

/** Mean x of the destructible bricks left, or the field center. */
function brickCentroidX(w: World): number {
  let sum = 0;
  let n = 0;
  for (let row = 0; row < BRICK_ROWS; row++)
    for (let col = 0; col < BRICK_COLS; col++) {
      const def = BRICKS[w.bricks.type[col + row * BRICK_COLS] as number];
      if (!def || def.indestructible) continue;
      sum += brickCenterX(col);
      n++;
    }
  return n ? sum / n : WORLD_W / 2;
}

interface Seen {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  some: boolean;
}

export function createBot(id: BotId, seed = 'bot'): Bot {
  const skill = SKILLS[id];
  const rng: Rng = createRng(`${id}:${seed}`);
  // What the bot "sees": the most urgent ball, `delay` ticks late.
  const history: Seen[] = [];
  let err = 0;
  let aim = 0;
  let wasDescending = false;
  let serveWait = 0;

  function urgent(w: World): Ball | null {
    let best: Ball | null = null;
    let bestT = Infinity;
    const top = w.paddle.y - w.paddle.h / 2;
    for (let i = 0; i < w.balls.count; i++) {
      const b = w.balls.items[i] as Ball;
      if (!b.active || b.stuck) continue;
      const t = b.vy > 0 ? (top - b.y) / b.vy : 10 + (b.y + 400) / Math.max(1, -b.vy);
      if (t < bestT) {
        bestT = t;
        best = b;
      }
    }
    return best;
  }

  return {
    name: id,
    act(w) {
      const input = w.input;
      const p = w.paddle;
      input.targetX = null;
      input.moveX = 0;
      input.emit = 0;
      input.launch = false;

      let stuck = false;
      for (let i = 0; i < w.balls.count; i++) {
        const b = w.balls.items[i] as Ball;
        if (b.active && b.stuck) stuck = true;
      }
      if (stuck) {
        // A person looks, then taps.
        if (++serveWait > 30 + skill.delay) {
          input.launch = true;
          serveWait = 0;
        }
      } else serveWait = 0;

      const now = urgent(w);
      history.push(
        now
          ? { x: now.x, y: now.y, vx: now.vx, vy: now.vy, r: now.r, some: true }
          : { x: p.x, y: 0, vx: 0, vy: 0, r: 3, some: false },
      );
      if (history.length > skill.delay + 1) history.shift();
      const seen = history[0] as Seen;
      if (!seen.some) return;

      const top = p.y - p.h / 2;
      const descending = seen.vy > 0;
      if (descending && !wasDescending) {
        err = (rng.next() + rng.next() + rng.next() - 1.5) * 2 * skill.aimError;
        // Send it toward where the bricks are, off-center so no bounce repeats.
        const toward = brickCentroidX(w) >= seen.x ? 1 : -1;
        aim = toward * (0.15 + 0.5 * rng.next()) * (rng.chance(0.8) ? 1 : -1);
      }
      wasDescending = descending;

      // Extrapolate the stale sighting to now, then to the paddle.
      const lag = (history.length - 1) / 60;
      const ghost = {
        x: seen.x + seen.vx * lag,
        y: seen.y + seen.vy * lag,
        vx: seen.vx,
        vy: seen.vy,
        r: seen.r,
      } as Ball;
      const land = descending ? landingX(ghost, top - seen.r) + err : seen.x;
      // Hitting right of center sends the ball right: stand left of the landing to aim right.
      const target = land - (descending ? aim * (p.w / 2) : 0);
      input.moveX = Math.max(-1, Math.min(1, (target - p.x) / 6));

      if (!skill.plasma || !now) return;
      const b = now;
      const tLand = b.vy > 0 ? (top - b.r - b.y) / b.vy : Infinity;
      const reach = Math.abs(landingX(b, top - b.r) - p.x) - p.w / 2;
      const willMiss = b.vy > 0 && reach > PADDLE.maxSpeed * tLand * 0.9;
      const over = Math.abs(b.x - p.x) < p.w / 2 + 4;
      const height = top - b.y;
      if (willMiss && height < 110 && Math.abs(b.x - p.x) < 60 && p.energy > 0.05) {
        // Out of reach: drag it home.
        input.emit = -1;
      } else if (b.vy > 0 && over && height < 150 && height > 8 && p.energy > 0.3) {
        // Under a falling ball: blow it back up and keep the combo.
        input.emit = 1;
      }
    },
  };
}
