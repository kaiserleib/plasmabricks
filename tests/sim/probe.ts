import { createGame } from '../../src/game/game';
import { SIM_MODULES } from '../../src/game/modules';
import { clearBricks, setBrick } from '../../src/sim/bricks';
import { spawnBall } from '../../src/sim/spawn';
import { PADDLE_Y, type Ball } from '../../src/sim/types';
import { DT } from './harness';

export interface DropOptions {
  /** Ball start. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Paddle x (held still). */
  paddleX: number;
  /** Throttle held from `emitFrom` seconds on. */
  emit: number;
  emitFrom?: number;
  seconds?: number;
  levelIndex?: number;
  trace?: boolean;
}

export interface DropResult {
  /** Lowest point the ball reached before turning (or the end). */
  maxY: number;
  /** The ball touched the paddle. */
  paddle: boolean;
  lost: boolean;
  /** Where it was after `seconds`. */
  endX: number;
  endY: number;
  endVx: number;
  endVy: number;
  /** x when it crossed the paddle line (or NaN). */
  crossX: number;
  /** Seconds until vy first turned negative (NaN = never). */
  turnT: number;
}

/** One ball dropped into an empty field over a still paddle with the throttle held. */
export function dropBall(o: DropOptions): DropResult {
  // The paddle's plasma on its own: the house jets would blow the ball about.
  const game = createGame({
    levelIndex: o.levelIndex ?? 0,
    seed: 'probe',
    modules: SIM_MODULES.filter((m) => m.name !== 'rivals'),
  });
  const w = game.world;
  game.step(DT);
  clearBricks(w);
  // One brick out of the way keeps the director from calling the level clear.
  setBrick(w, 0, 0, 1);
  w.balls.clear();
  w.phase = 'play';
  w.paddle.x = o.paddleX;
  const b = spawnBall(w, o.x, o.y, o.vx, o.vy) as Ball;
  const res: DropResult = {
    maxY: o.y,
    paddle: false,
    lost: false,
    endX: 0,
    endY: 0,
    endVx: 0,
    endVy: 0,
    crossX: NaN,
    turnT: NaN,
  };
  w.events.on('ballPaddle', () => (res.paddle = true));
  w.events.on('ballLost', () => (res.lost = true));
  const n = Math.round((o.seconds ?? 2.5) * 60);
  const top = PADDLE_Y - 3 - 3;
  for (let i = 0; i < n && !res.lost; i++) {
    w.input.moveX = 0;
    w.input.targetX = o.paddleX;
    w.input.emit = i * DT >= (o.emitFrom ?? 0) ? o.emit : 0;
    const beforeY = b.y;
    game.step(DT);
    if (!b.active) break;
    if (o.trace && i % 4 === 0)
      console.log(
        `t ${(i * DT).toFixed(2)} ball (${b.x.toFixed(0)},${b.y.toFixed(0)}) v (${b.vx.toFixed(0)},${b.vy.toFixed(0)}) flow (${w.fluid.sampleU(b.x, b.y).toFixed(0)},${w.fluid.sampleV(b.x, b.y).toFixed(0)}) emit ${w.paddle.emit}`,
      );
    if (b.y > res.maxY) res.maxY = b.y;
    if (Number.isNaN(res.crossX) && beforeY < top && b.y >= top) res.crossX = b.x;
    if (Number.isNaN(res.turnT) && b.vy < 0) res.turnT = (i + 1) * DT;
    res.endX = b.x;
    res.endY = b.y;
    res.endVx = b.vx;
    res.endVy = b.vy;
  }
  return res;
}
