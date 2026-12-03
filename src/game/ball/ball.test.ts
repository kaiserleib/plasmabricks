import { autoAdvance } from '../director';
import { describe, expect, it } from 'vitest';
import { BALL } from '../../content/ball';
import { brickTypeOf } from '../../content/bricks';
import type { LevelDef } from '../../content/levels';
import { TUNING } from '../../content/tuning';
import type { GameEvents } from '../../engine/events';
import {
  brickAt,
  brickCenterX,
  brickCenterY,
  brickLeft,
  brickTop,
  colAt,
  rowAt,
  setBrick,
} from '../../sim/bricks';
import { spawnBall, spawnStuckBall } from '../../sim/spawn';
import {
  BALL_R,
  BRICK_H,
  BRICK_W,
  PADDLE_H,
  PADDLE_Y,
  WORLD_H,
  WORLD_W,
  type Ball,
  type Collider,
  type Fluid,
} from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { createHeadlessGame } from '../game';
import { ballModule } from './index';

const DT = 1 / 60;
const system = ballModule.systems![0]!;
const PADDLE_TOP = PADDLE_Y - PADDLE_H / 2;
const DEG = Math.PI / 180;

function level(ballSpeed: number): LevelDef {
  return { id: 't', name: 'T', zone: 1, rows: [], ballSpeed, song: '', bg: '' };
}

function stubFlow(w: World, u: (x: number, y: number) => number, v = u): void {
  const f = w.fluid as { -readonly [K in keyof Fluid]: Fluid[K] };
  f.sampleU = u;
  f.sampleV = v;
}

/** A world with only the ball system and still plasma. */
function setup(seed = 'ball', ballSpeed = 150): World {
  const w = createWorld({ seed });
  ballModule.init?.(w);
  w.level = level(ballSpeed);
  w.phase = 'play';
  stubFlow(w, () => 0);
  return w;
}

function tick(w: World): void {
  w.tick++;
  w.time += DT;
  system.update(w, DT);
  w.balls.compact();
  w.input.launch = false;
}

function run(w: World, seconds: number, each?: () => void): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    tick(w);
    each?.();
  }
}

function log<K extends keyof GameEvents>(w: World, type: K): GameEvents[K][] {
  const out: GameEvents[K][] = [];
  w.events.on(type, (e) => out.push(e));
  return out;
}

function sfx(w: World): string[] {
  const out: string[] = [];
  w.events.on('sfx', (e) => out.push(e.id));
  return out;
}

/** How deep a ball sits inside any brick, px (0 = clear). */
function brickPenetration(w: World, b: Ball): number {
  let worst = 0;
  for (let row = rowAt(b.y - b.r); row <= rowAt(b.y + b.r); row++) {
    for (let col = colAt(b.x - b.r); col <= colAt(b.x + b.r); col++) {
      if (brickAt(w.bricks, col, row) === 0) continue;
      const px = Math.min(Math.max(b.x, brickLeft(col)), brickLeft(col) + BRICK_W);
      const py = Math.min(Math.max(b.y, brickTop(row)), brickTop(row) + BRICK_H);
      worst = Math.max(worst, b.r - Math.hypot(b.x - px, b.y - py));
    }
  }
  return worst;
}

/** Does the segment a→b touch the brick cell's rectangle? (Liang–Barsky) */
function crossesBrick(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  col: number,
  row: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const p = [-dx, dx, -dy, dy];
  const q = [
    ax - brickLeft(col),
    brickLeft(col) + BRICK_W - ax,
    ay - brickTop(row),
    brickTop(row) + BRICK_H - ay,
  ];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i]! < 0) return false;
      continue;
    }
    const t = q[i]! / p[i]!;
    if (p[i]! < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
  }
  return t0 <= t1;
}

function speedOf(b: Ball): number {
  return Math.hypot(b.vx, b.vy);
}

/** Degrees from straight up, positive to the right. */
function angleOf(b: Ball): number {
  return Math.atan2(b.vx, -b.vy) / DEG;
}

const STEEL = brickTypeOf('#');
const PINK = brickTypeOf('a');
const CHROME = brickTypeOf('2');

describe('serve', () => {
  it('a stuck ball rides the paddle', () => {
    const w = setup();
    w.phase = 'serve';
    w.phase = 'serve';
    const b = spawnStuckBall(w)!;
    b.stuckDx = 5;
    w.paddle.x = 60;
    tick(w);
    expect(b.stuck).toBe(true);
    expect(b.x).toBe(65);
    expect(b.y).toBe(PADDLE_TOP - BALL_R);
    w.paddle.x = 200;
    tick(w);
    expect(b.x).toBe(205);
    expect(b.prevX).toBe(65);
  });

  it('launch serves upward at the level speed and emits', () => {
    const w = setup();
    w.phase = 'serve';
    const served = log(w, 'ballServed');
    const sounds = sfx(w);
    w.phase = 'serve';
    const b = spawnStuckBall(w)!;
    tick(w);
    expect(served).toHaveLength(0);
    w.input.launch = true;
    tick(w);
    expect(b.stuck).toBe(false);
    expect(served).toHaveLength(1);
    expect(served[0]!.ball).toBe(b);
    expect(sounds).toContain('serve');
    expect(b.vy).toBeLessThan(0);
    expect(speedOf(b)).toBeCloseTo(150, 6);
    expect(Math.abs(angleOf(b))).toBeCloseTo(BALL.serveLean, 6);
    const y0 = b.y;
    tick(w);
    expect(b.y).toBeLessThan(y0);
  });

  it('a jet serves too, a weak one does not', () => {
    const w = setup();
    w.phase = 'serve';
    const b = spawnStuckBall(w)!;
    w.input.emit = 0.2;
    tick(w);
    expect(b.stuck).toBe(true);
    w.input.emit = 0.5;
    tick(w);
    expect(b.stuck).toBe(false);
  });

  it('the angle follows the offset and paddle velocity, never flatter than 30 degrees', () => {
    const w = setup();
    w.phase = 'serve';
    const b = spawnStuckBall(w)!;
    b.stuckDx = w.paddle.w / 4;
    w.input.launch = true;
    tick(w);
    expect(angleOf(b)).toBeCloseTo(BALL.edgeAngle / 2, 6);

    const w2 = setup();
    const b2 = spawnStuckBall(w2)!;
    b2.stuckDx = -w2.paddle.w / 2;
    w2.paddle.vx = -900;
    w2.input.launch = true;
    tick(w2);
    expect(angleOf(b2)).toBeCloseTo(-60, 6);
    expect(speedOf(b2)).toBeCloseTo(150, 6);
  });

  it('serves slower while slow is on', () => {
    const w = setup();
    w.run.effects.slow = 5;
    w.phase = 'serve';
    const b = spawnStuckBall(w)!;
    w.input.launch = true;
    tick(w);
    expect(speedOf(b)).toBeCloseTo(150 * BALL.slowFactor, 6);
  });

  it('nothing moves outside serve and play', () => {
    const w = setup();
    const b = spawnBall(w, 100, 300, 0, -150)!;
    w.phase = 'clear';
    run(w, 0.5);
    expect(b.y).toBe(300);
    expect(b.prevY).toBe(300);
  });
});

describe('walls', () => {
  it('left, right and top reflect and emit', () => {
    const w = setup();
    const walls = log(w, 'ballWall');
    const sounds = sfx(w);
    const b = spawnBall(w, 10, 300, -150, 0)!;
    b.vy = -40; // not a stall
    run(w, 0.2);
    expect(b.vx).toBeGreaterThan(0);
    expect(walls).toHaveLength(1);
    expect(walls[0]!.x).toBe(BALL_R);
    expect(sounds).toEqual(['wall_hit']);

    b.x = WORLD_W - 10;
    run(w, 0.2);
    expect(b.vx).toBeLessThan(0);
    expect(walls).toHaveLength(2);

    b.x = 120;
    b.y = 8;
    b.vx = 0;
    b.vy = -150;
    run(w, 0.2);
    expect(b.vy).toBeGreaterThan(0);
    expect(walls).toHaveLength(3);
    expect(b.y).toBeGreaterThanOrEqual(BALL_R);
  });
});

describe('paddle', () => {
  function drop(w: World, dx: number, vx = 0): Ball {
    const b = spawnBall(w, w.paddle.x + dx, PADDLE_TOP - 12, vx, 150)!;
    run(w, 0.15);
    return b;
  }

  it('center goes straight up', () => {
    const w = setup();
    const hits = log(w, 'ballPaddle');
    const haptics = log(w, 'haptic');
    const sounds = sfx(w);
    const b = drop(w, 0);
    expect(hits).toHaveLength(1);
    expect(sounds).toEqual(['paddle_hit']);
    expect(haptics).toEqual([{ kind: 'light' }]);
    expect(b.vy).toBeLessThan(0);
    expect(angleOf(b)).toBeCloseTo(0, 6);
    expect(b.y).toBeLessThan(PADDLE_TOP - BALL_R);
  });

  it('edges go out at 65 degrees, by side', () => {
    const w = setup();
    const right = drop(w, w.paddle.w / 2);
    expect(angleOf(right)).toBeCloseTo(BALL.edgeAngle, 4);
    const w2 = setup();
    const left = drop(w2, -w2.paddle.w / 2);
    expect(angleOf(left)).toBeCloseTo(-BALL.edgeAngle, 4);
    const w3 = setup();
    const half = drop(w3, w3.paddle.w / 4);
    expect(angleOf(half)).toBeCloseTo(BALL.edgeAngle / 2, 4);
  });

  it('keeps the speed and adds a share of the paddle velocity', () => {
    const w = setup();
    w.paddle.vx = 200;
    const b = spawnBall(w, w.paddle.x, PADDLE_TOP - 4, 0, 150)!;
    tick(w);
    expect(b.vy).toBeLessThan(0);
    expect(speedOf(b)).toBeCloseTo(150, 0);
    expect(angleOf(b)).toBeCloseTo(Math.atan2(50, 150) / DEG, 1);
  });

  it('a fast paddle cannot flatten the bounce past 15 degrees from horizontal', () => {
    const w = setup();
    w.paddle.vx = 2000;
    const b = spawnBall(w, w.paddle.x + 10, PADDLE_TOP - 4, 0, 150)!;
    tick(w);
    expect(angleOf(b)).toBeCloseTo(90 - BALL.minBounceAngle, 4);
  });

  it('a ball already below the paddle top passes through', () => {
    const w = setup();
    const hits = log(w, 'ballPaddle');
    const b = spawnBall(w, w.paddle.x, PADDLE_Y + 2, 0, 150)!;
    run(w, 0.05);
    expect(hits).toHaveLength(0);
    expect(b.vy).toBeGreaterThan(0);
  });

  it('a ball rising through the paddle is not bounced', () => {
    const w = setup();
    const hits = log(w, 'ballPaddle');
    const b = spawnBall(w, w.paddle.x, PADDLE_Y + 12, 0, -150)!;
    run(w, 0.2);
    expect(hits).toHaveLength(0);
    expect(b.y).toBeLessThan(PADDLE_TOP);
  });

  it('misses beside the paddle', () => {
    const w = setup();
    const hits = log(w, 'ballPaddle');
    drop(w, w.paddle.w / 2 + BALL_R + 2);
    expect(hits).toHaveLength(0);
  });

  it('catch sticks the ball where it landed, and it can be served again', () => {
    const w = setup();
    w.run.effects.catch = 10;
    const hits = log(w, 'ballPaddle');
    const served = log(w, 'ballServed');
    const b = drop(w, 7);
    expect(b.stuck).toBe(true);
    expect(b.stuckDx).toBeCloseTo(7, 6);
    expect(hits).toHaveLength(1);
    w.paddle.x += 30;
    tick(w);
    expect(b.x).toBeCloseTo(w.paddle.x + 7, 6);
    expect(b.y).toBe(PADDLE_TOP - BALL_R);
    w.input.launch = true;
    tick(w);
    expect(b.stuck).toBe(false);
    expect(served).toHaveLength(1);
    expect(b.vx).toBeGreaterThan(0);
  });

  it('a caught ball is let go when the catch effect ends, but a serve waits for the player', () => {
    const w = setup();
    w.run.effects.catch = 10;
    const b = drop(w, 0);
    expect(b.stuck).toBe(true);
    run(w, 1);
    expect(b.stuck).toBe(true);
    w.run.effects.catch = 0;
    tick(w);
    expect(b.stuck).toBe(false);
    expect(b.vy).toBeLessThan(0);

    const w2 = setup();
    w2.phase = 'serve';
    const waiting = spawnStuckBall(w2)!;
    run(w2, 3);
    expect(waiting.stuck).toBe(true);
  });
});

describe('bricks', () => {
  /** One brick at (5, 8): x 100..120, y 124..136. */
  function oneBrick(type = CHROME, seed = 'ball', ballSpeed = 150): World {
    const w = setup(seed, ballSpeed);
    setBrick(w, 5, 8, type);
    return w;
  }
  const cx = brickCenterX(5);
  const cy = brickCenterY(8);

  it('bounces off the bottom face and damages once', () => {
    const w = oneBrick();
    const hits = log(w, 'brickHit');
    const b = spawnBall(w, cx + 3, cy + 20, 0, -150)!;
    run(w, 0.2);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.vx).toBe(0);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.hpLeft).toBe(1);
  });

  it('bounces off the top face', () => {
    const w = oneBrick();
    const b = spawnBall(w, cx - 4, cy - 20, 20, 150)!;
    run(w, 0.2);
    expect(b.vy).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(b.y).toBeLessThan(brickTop(8));
  });

  it('bounces off the side faces', () => {
    const w = oneBrick();
    const b = spawnBall(w, cx - 25, cy, 150, -30)!;
    run(w, 0.15);
    expect(b.vx).toBeLessThan(0);
    expect(b.vy).toBeLessThan(0);
    const w2 = oneBrick();
    const b2 = spawnBall(w2, cx + 25, cy + 1, -150, 30)!;
    run(w2, 0.15);
    expect(b2.vx).toBeGreaterThan(0);
    expect(b2.vy).toBeGreaterThan(0);
  });

  it('a corner hit reflects on the dominant axis only', () => {
    // Rising under the bottom-left corner, mostly below it: bounce down.
    const w = oneBrick();
    const hits = log(w, 'brickHit');
    const b = spawnBall(w, brickLeft(5) - 1, cy + 20, 30, -150)!;
    run(w, 0.15);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(hits).toHaveLength(1);

    // Flying right into the top-left corner, mostly beside it: bounce back.
    const w2 = oneBrick();
    const b2 = spawnBall(w2, brickLeft(5) - 20, brickTop(8) - 1, 150, 30)!;
    run(w2, 0.15);
    expect(b2.vx).toBeLessThan(0);
    expect(b2.vy).toBeGreaterThan(0);
  });

  it('the seam between two bricks is a flat face', () => {
    const w = oneBrick();
    setBrick(w, 6, 8, CHROME);
    const hits = log(w, 'brickHit');
    const b = spawnBall(w, brickLeft(6), cy + 20, 0, -150)!;
    run(w, 0.2);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.vx).toBe(0);
    expect(hits).toHaveLength(1);
  });

  it('destroys a one-hit brick with cause ball', () => {
    const w = oneBrick(PINK);
    const gone = log(w, 'brickDestroyed');
    const b = spawnBall(w, cx, cy + 20, 0, -150)!;
    run(w, 0.2);
    expect(gone).toHaveLength(1);
    expect(gone[0]!.cause).toBe('ball');
    expect(gone[0]!.ball).toBe(b);
    expect(b.vy).toBeGreaterThan(0);
  });

  it('never tunnels through or rests inside a brick at 400 px/s', () => {
    const w = oneBrick(STEEL, 'tunnel', 400);
    const hits = log(w, 'brickHit');
    for (let shot = 0; shot < 400; shot++) {
      const from = w.rng.range(0, Math.PI * 2);
      const dist = w.rng.range(14, 40);
      const sx = cx + Math.cos(from) * dist * 1.6;
      const sy = cy + Math.sin(from) * dist;
      // Aim at a random point of the brick, edges and corners included.
      const tx = brickLeft(5) + w.rng.range(0, BRICK_W);
      const ty = brickTop(8) + w.rng.range(0, BRICK_H);
      const d = Math.hypot(tx - sx, ty - sy);
      const b = spawnBall(w, sx, sy, ((tx - sx) / d) * 400, ((ty - sy) / d) * 400)!;
      hits.length = 0;
      for (let i = 0; i < 12; i++) {
        tick(w);
        expect(brickPenetration(w, b)).toBeLessThan(1e-6);
        // The tick's chord never cuts the brick: nothing passed through it.
        expect(crossesBrick(b.prevX, b.prevY, b.x, b.y, 5, 8), `shot ${shot}`).toBe(false);
      }
      expect(hits.length, `shot ${shot}`).toBeGreaterThan(0);
      w.balls.clear();
    }
  });

  it('never tunnels through a destructible brick either', () => {
    const w = setup('tunnel2', 400);
    for (let shot = 0; shot < 200; shot++) {
      setBrick(w, 5, 8, PINK);
      const from = w.rng.range(0, Math.PI * 2);
      const sx = cx + Math.cos(from) * 40;
      const sy = cy + Math.sin(from) * 30;
      const tx = brickLeft(5) + w.rng.range(1, BRICK_W - 1);
      const ty = brickTop(8) + w.rng.range(1, BRICK_H - 1);
      const d = Math.hypot(tx - sx, ty - sy);
      spawnBall(w, sx, sy, ((tx - sx) / d) * 400, ((ty - sy) / d) * 400);
      run(w, 0.2);
      expect(w.bricks.remaining, `shot ${shot}`).toBe(0);
      w.balls.clear();
    }
  });

  it('a brick that appears on top of the ball pushes it out', () => {
    const w = setup();
    const b = spawnBall(w, cx + 2, cy + 3, 40, -150)!;
    setBrick(w, 5, 8, STEEL);
    tick(w);
    expect(brickPenetration(w, b)).toBeLessThan(1e-6);
    expect(b.y).toBeGreaterThan(cy);
  });

  it('fire pierces destructible bricks without turning', () => {
    const w = setup();
    for (let row = 6; row <= 9; row++) setBrick(w, 5, row, CHROME);
    w.run.effects.fire = 5;
    const gone = log(w, 'brickDestroyed');
    const b = spawnBall(w, cx, brickTop(10) + 15, 0, -150)!;
    run(w, 0.6);
    expect(gone).toHaveLength(4);
    expect(gone.every((e) => e.cause === 'fire' && e.ball === b)).toBe(true);
    expect(b.vy).toBeLessThan(0);
    expect(b.vx).toBe(0);
    expect(b.y).toBeLessThan(brickTop(6));
  });

  it('fire still bounces off steel', () => {
    const w = oneBrick(STEEL);
    w.run.effects.fire = 5;
    const b = spawnBall(w, cx, cy + 20, 0, -150)!;
    run(w, 0.2, () => expect(brickPenetration(w, b)).toBeLessThan(1e-6));
    expect(b.vy).toBeGreaterThan(0);
    expect(brickAt(w.bricks, 5, 8)).toBe(STEEL);
  });

  it('a ball taken away by a brick event is left alone for the rest of the tick', () => {
    const w = oneBrick(PINK);
    const b = spawnBall(w, cx, cy + 20, 0, -150)!;
    w.events.on('brickDestroyed', () => w.balls.release(b));
    let y = 0;
    w.events.on('brickDestroyed', () => (y = b.y));
    run(w, 0.2);
    expect(b.active).toBe(false);
    expect(b.y).toBe(y);
    expect(w.balls.count).toBe(0);
  });
});

describe('colliders', () => {
  function collider(part: Partial<Collider>): Collider {
    return {
      active: true,
      shape: 'circle',
      x: 120,
      y: 200,
      hw: 0,
      hh: 0,
      r: 10,
      kick: 0,
      onHit: null,
      ...part,
    };
  }

  it('a circle reflects about the contact normal, kicks, and reports the hit', () => {
    const w = setup();
    let called = 0;
    const c = collider({ kick: 60, onHit: () => called++ });
    w.colliders.push(c);
    const hits = log(w, 'ballCollider');
    const b = spawnBall(w, 120, 240, 0, -150)!;
    let maxVy = 0;
    run(w, 0.2, () => {
      if (called === 1) maxVy = Math.max(maxVy, b.vy);
    });
    expect(called).toBe(1);
    // 150 in, 150 + 60 out (less a tick of relaxation).
    expect(maxVy).toBeGreaterThan(205);
    expect(maxVy).toBeLessThan(211);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.y).toBeCloseTo(210, 3);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.vx).toBeCloseTo(0, 6);
    expect(Math.hypot(b.x - c.x, b.y - c.y)).toBeGreaterThanOrEqual(c.r + b.r);
  });

  it('a glancing circle hit deflects sideways', () => {
    const w = setup();
    w.colliders.push(collider({}));
    const b = spawnBall(w, 127, 240, 0, -150)!;
    run(w, 0.2);
    expect(b.vx).toBeGreaterThan(50);
  });

  it('a box reflects on its faces', () => {
    const w = setup();
    w.colliders.push(collider({ shape: 'box', hw: 20, hh: 8, r: 0 }));
    const b = spawnBall(w, 110, 230, 20, -150)!;
    run(w, 0.2);
    expect(b.vy).toBeGreaterThan(0);
    expect(b.vx).toBeGreaterThan(0);
    const b2 = spawnBall(w, 80, 200, 150, -30)!;
    run(w, 0.2);
    expect(b2.vx).toBeLessThan(0);
    expect(b2.x).toBeLessThan(100 - BALL_R + 1e-6);
  });

  it('inactive colliders are ignored', () => {
    const w = setup();
    w.colliders.push(collider({ active: false }));
    const hits = log(w, 'ballCollider');
    const b = spawnBall(w, 120, 240, 0, -150)!;
    run(w, 0.4);
    expect(hits).toHaveLength(0);
    expect(b.y).toBeLessThan(190);
  });

  it('a collider cannot press the ball into a brick or a wall', () => {
    const w = setup();
    setBrick(w, 0, 8, STEEL);
    // A box sweeping left along the underside of the brick, toward the wall.
    const c = collider({ shape: 'box', x: 60, y: brickTop(9) + 4, hw: 10, hh: 6, r: 0 });
    w.colliders.push(c);
    const b = spawnBall(w, 30, brickTop(9) + 5, 100, -60)!;
    run(w, 1.5, () => {
      c.x = Math.max(c.x - 0.6, 4);
      expect(brickPenetration(w, b)).toBeLessThan(1e-6);
      expect(b.x).toBeGreaterThanOrEqual(b.r);
      expect(b.x).toBeLessThanOrEqual(WORLD_W - b.r);
    });
  });
});

describe('floor', () => {
  it('a ball below the floor is lost, with the number left', () => {
    const w = setup();
    const lost = log(w, 'ballLost');
    const sounds = sfx(w);
    spawnBall(w, 50, 300, 0, -150);
    spawnBall(w, 80, 300, 0, -150);
    const b = spawnBall(w, 200, WORLD_H - 4, 0, 150)!;
    run(w, 0.2);
    expect(lost).toEqual([{ x: 200, left: 2 }]);
    expect(sounds).toEqual(['ball_lost']);
    expect(b.active).toBe(false);
    expect(w.balls.count).toBe(2);
  });

  it('two balls lost on the same tick count down', () => {
    const w = setup();
    const lost = log(w, 'ballLost');
    spawnBall(w, 50, WORLD_H + 2, 0, 150);
    spawnBall(w, 80, WORLD_H + 2, 0, 150);
    tick(w);
    expect(lost.map((e) => e.left)).toEqual([1, 0]);
  });

  it('a released ball is not moved again', () => {
    const w = setup();
    const b = spawnBall(w, 50, WORLD_H + 2, 0, 150)!;
    w.events.on('ballLost', () => {
      b.x = 77;
    });
    tick(w);
    expect(b.x).toBe(77);
  });

  it('the barrier saves one ball, once', () => {
    const w = setup();
    w.run.effects.barrier = 1;
    const saved = log(w, 'barrierSaved');
    const lost = log(w, 'ballLost');
    const sounds = sfx(w);
    const b = spawnBall(w, 200, WORLD_H - 20, 0, 150)!;
    run(w, 0.2);
    expect(saved).toEqual([{ x: 200 }]);
    expect(sounds).toEqual(['barrier_save']);
    expect(w.run.effects.barrier).toBe(0);
    expect(b.vy).toBeLessThan(0);
    expect(b.y).toBeLessThanOrEqual(WORLD_H - BALL.barrierInset);

    b.y = WORLD_H - 20;
    b.vy = 150;
    run(w, 0.3);
    expect(saved).toHaveLength(1);
    expect(lost).toHaveLength(1);
  });
});

describe('flow coupling', () => {
  it('a uniform updraft lifts a slow falling ball', () => {
    const w = setup();
    stubFlow(
      w,
      () => 0,
      () => -300,
    );
    const b = spawnBall(w, 120, 250, 20, 110)!;
    run(w, 0.1);
    expect(b.vy).toBeLessThan(110);
    run(w, 0.9);
    expect(b.vy).toBeLessThan(-100);
    expect(b.y).toBeLessThan(250);
  });

  it('a crosswind bends the path', () => {
    const still = setup();
    const a = spawnBall(still, 60, 360, 0, -150)!;
    run(still, 1);
    const windy = setup();
    stubFlow(
      windy,
      () => 200,
      () => 0,
    );
    const b = spawnBall(windy, 60, 360, 0, -150)!;
    run(windy, 1);
    expect(a.x).toBeCloseTo(60, 6);
    expect(b.x - a.x).toBeGreaterThan(40);
  });

  it('follows the real solver: a jet under a falling ball turns it around', () => {
    const game = createHeadlessGame({ seed: 'jet' });
    const w = game.world;
    game.step(DT);
    w.balls.clear();
    w.phase = 'play';
    const b = spawnBall(w, 120, 280, 0, 110)!;
    let minVy = b.vy;
    for (let i = 0; i < 90 && b.active; i++) {
      for (let k = -3; k <= 3; k++) w.fluid.addForce(120 + k * 6, 366, 0, -12000 * DT, 10);
      game.step(DT);
      minVy = Math.min(minVy, b.vy);
    }
    expect(minVy).toBeLessThan(-100);
  });

  it('stirs the plasma along its path and leaves dye', () => {
    const w = setup();
    const b = spawnBall(w, 120, 300, 0, -150)!;
    tick(w);
    const i = Math.floor(b.prevX / 4) + Math.floor(b.prevY / 4) * w.fluid.w;
    expect(w.fluid.v[i]).toBeLessThan(0);
    expect(Math.abs(w.fluid.v[i]!)).toBeLessThan(150 * 0.07);
    expect(w.fluid.r[i]).toBeGreaterThan(0);
    expect(w.fluid.r[i]).toBe(w.fluid.b[i]);
  });

  it('relaxes toward the base speed, and slow lowers it', () => {
    const w = setup();
    const b = spawnBall(w, 120, 390, 0, -250)!;
    tick(w);
    expect(speedOf(b)).toBeLessThan(250);
    run(w, 2);
    expect(speedOf(b)).toBeGreaterThan(150);
    expect(speedOf(b)).toBeLessThan(175);

    const s = setup();
    s.run.effects.slow = 10;
    const c = spawnBall(s, 120, 390, 0, -150)!;
    tick(s);
    expect(speedOf(c)).toBeLessThan(150);
    run(s, 2.2);
    expect(speedOf(c)).toBeGreaterThan(105);
    expect(speedOf(c)).toBeLessThan(115);
  });

  it('speed never leaves the top of the band over 60 s of random flow', () => {
    const w = setup('band');
    let u = 0;
    let v = 0;
    stubFlow(
      w,
      () => u,
      () => v,
    );
    const b = spawnBall(w, 120, 300, 60, -140)!;
    const hi = 150 * TUNING.ballSpeedMax + 1e-6;
    let max = 0;
    run(w, 60, () => {
      if (w.tick % 20 === 0) {
        u = w.rng.range(-700, 700);
        v = w.rng.range(-700, 700);
      }
      // Keep it in play: a floor of sorts.
      if (b.y > 380 && b.vy > 0) b.vy = -b.vy;
      max = Math.max(max, speedOf(b));
    });
    expect(max).toBeLessThanOrEqual(hi);
    expect(max).toBeGreaterThan(150 * 1.5);
  });

  it('a headwind stops and turns a ball: the floor of the band yields to braking', () => {
    const w = setup('headwind');
    stubFlow(
      w,
      () => 0,
      () => -400,
    );
    const b = spawnBall(w, 120, 150, 0, 150)!;
    run(w, 0.5);
    expect(b.vy).toBeLessThan(-100);
    expect(Math.abs(b.vx)).toBeLessThan(1);
    expect(b.y).toBeLessThan(200);
  });

  it('a ball left slow in still plasma is back at the floor of the band within half a second', () => {
    const w = setup('recover');
    stubFlow(
      w,
      () => 0,
      () => 0,
    );
    const b = spawnBall(w, 120, 150, 0, 10)!;
    run(w, 0.5);
    expect(speedOf(b)).toBeGreaterThanOrEqual(150 * TUNING.ballSpeedMin - 1e-6);
  });
});

describe('anti-stall', () => {
  it('a flat ball high up is turned toward the paddle after 1.5 s', () => {
    const w = setup();
    const b = spawnBall(w, 120, 100, 150, 0)!;
    run(w, 1.4);
    expect(b.vy).toBe(0);
    run(w, 0.2);
    expect(b.vy).toBeGreaterThan(50);
    expect(speedOf(b)).toBeCloseTo(150, 0);
  });

  it('a flat ball low down is turned upward', () => {
    const w = setup();
    const b = spawnBall(w, 120, 300, -150, 10)!;
    run(w, 1.6);
    expect(b.vy).toBeLessThan(-50);
  });

  it('a ball that keeps moving vertically is left alone', () => {
    const w = setup();
    const b = spawnBall(w, 20, 300, 145, -40)!;
    run(w, 3, () => {
      if (b.y < 60) b.y += 200;
    });
    expect(b.vy).toBeCloseTo(-40, 0);
  });
});

describe('bookkeeping', () => {
  it('keeps prev position and age', () => {
    const w = setup();
    const b = spawnBall(w, 120, 300, 0, -150)!;
    tick(w);
    expect(b.prevY).toBe(300);
    expect(b.y).toBeCloseTo(297.5, 6);
    expect(b.age).toBeCloseTo(DT, 9);
    tick(w);
    expect(b.prevY).toBeCloseTo(297.5, 6);
  });

  it('is one system and one layer at z 60', () => {
    expect(ballModule.systems).toHaveLength(1);
    expect(ballModule.layers).toHaveLength(1);
    expect(ballModule.layers![0]!.z).toBe(60);
  });

  it('draws without a sprite and with a trail', () => {
    const w = setup();
    spawnBall(w, 120, 300, 0, -150);
    w.phase = 'serve';
    spawnStuckBall(w);
    run(w, 0.2);
    const calls: string[] = [];
    const r = {
      sprite: () => calls.push('sprite'),
      circle: () => calls.push('circle'),
    } as unknown as Parameters<NonNullable<typeof ballModule.layers>[0]['draw']>[1];
    ballModule.layers![0]!.draw(w, r, 0.5);
    // Flying ball + two fallback trail dots, stuck ball alone.
    expect(calls).toEqual(['circle', 'circle', 'circle', 'circle']);
  });
});

describe('fuzz on the test level', () => {
  for (const seed of ['fz1', 'fz2', 'fz3', 'fz4', 'fz5']) {
    it(`60 s of random play, seed ${seed}: no ball inside a brick or outside the walls`, () => {
      const game = createHeadlessGame({ seed });
      const w = game.world;
      const rng = w.rng.fork('fuzz');
      autoAdvance(w, true);
      const bumper: Collider = {
        active: true,
        shape: 'circle',
        x: 60,
        y: 190,
        hw: 0,
        hh: 0,
        r: 8,
        kick: 80,
        onHit: null,
      };
      const block: Collider = { ...bumper, shape: 'box', x: 180, y: 150, hw: 14, hh: 6, kick: 0 };
      w.events.on('levelStarted', () => w.colliders.push(bumper, block));
      let served = 0;
      let bounces = 0;
      let lost = 0;
      w.events.on('ballServed', () => served++);
      w.events.on('ballPaddle', () => bounces++);
      w.events.on('ballLost', () => lost++);
      let broken = 0;
      w.events.on('brickDestroyed', () => broken++);

      const p = w.paddle;
      let moveX = 0;
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 12 === 0) {
          moveX = rng.range(-1, 1);
          w.input.emit = rng.chance(0.5) ? rng.range(-1, 1) : 0;
        }
        w.input.launch = rng.chance(0.05);
        // Half the time the paddle chases the lowest ball, so play goes on.
        if (i % 600 < 300 && w.balls.count > 0) {
          let low = w.balls.items[0]!;
          for (let k = 1; k < w.balls.count; k++) {
            if (w.balls.items[k]!.y > low.y) low = w.balls.items[k]!;
          }
          moveX = Math.max(-1, Math.min(1, (low.x - p.x) / 8));
        }
        w.input.moveX = moveX;
        if (i % 240 === 0) {
          const fx = w.run.effects;
          const pick = rng.int(0, 5);
          if (pick === 0) fx.fire = 3;
          else if (pick === 1) fx.catch = 3;
          else if (pick === 2) fx.barrier = 1;
          else if (pick === 3) fx.slow = 3;
          else if (pick === 4 && w.phase === 'play') {
            spawnBall(w, rng.range(20, 220), 300, rng.range(-100, 100), -120);
          }
        }
        block.x = 180 + Math.sin(i / 40) * 40;
        // The fuzz is about collision, not the rules: never let the run end.
        w.run.lives = 5;

        game.step(DT);

        for (let k = 0; k < w.balls.count; k++) {
          const b = w.balls.items[k]!;
          if (!b.active) continue;
          expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
          expect(Number.isFinite(b.vx) && Number.isFinite(b.vy)).toBe(true);
          if (b.x < b.r || b.x > WORLD_W - b.r || b.y < b.r) {
            throw new Error(`tick ${i}: ball outside the walls at ${b.x}, ${b.y}`);
          }
          const pen = brickPenetration(w, b);
          if (pen > 1e-6) {
            throw new Error(`tick ${i}: ball ${pen} px inside a brick at ${b.x}, ${b.y}`);
          }
          if (!b.stuck) {
            const base = 150 * (w.run.effects.slow > 0 ? BALL.slowFactor : 1);
            // Bumper kicks may overshoot the band until the next tick's regulation.
            expect(speedOf(b)).toBeLessThan(base * TUNING.ballSpeedMax + 81);
          }
        }
      }
      expect(served).toBeGreaterThan(0);
      expect(bounces).toBeGreaterThan(0);
      expect(broken).toBeGreaterThan(3);
      expect(lost).toBeGreaterThan(0);
    }, 30_000);
  }
});

describe('ball: seeking after a dry spell', () => {
  /** Keeps one ball rising up the left side from low down, over and over. */
  function riseFor(w: World, seconds: number): Ball {
    let b = spawnBall(w, 30, 320, 0, -150) as Ball;
    run(w, seconds, () => {
      if (!b.active || b.vy > 0 || b.y < 250) {
        w.balls.clear();
        b = spawnBall(w, 30, 320, 0, -150) as Ball;
      }
    });
    w.balls.clear();
    b = spawnBall(w, 30, 320, 0, -150) as Ball;
    run(w, 0.25);
    return b;
  }

  it('leaves the ball alone at first, then leans it toward the nearest brick', () => {
    const w = setup();
    // More than `few` bricks, all up and to the right.
    for (let col = 6; col < 12; col++) {
      setBrick(w, col, 0, brickTypeOf('a'));
      setBrick(w, col, 1, brickTypeOf('a'));
    }
    expect(Math.abs(riseFor(w, 1).vx)).toBeLessThan(1);
    const late = riseFor(w, BALL.seek.after + BALL.seek.ramp);
    expect(late.vx).toBeGreaterThan(20);
    expect(late.vy).toBeLessThan(0);
  });

  it('starts sooner when only a few bricks are left, and a break resets it', () => {
    const w = setup();
    setBrick(w, 10, 2, brickTypeOf('a'));
    expect(riseFor(w, BALL.seek.afterFew + 1.5).vx).toBeGreaterThan(5);
    w.events.emit('brickDestroyed', {
      col: 0,
      row: 0,
      type: brickTypeOf('a'),
      x: 0,
      y: 0,
      cause: 'ball',
      ball: null,
    });
    expect(Math.abs(riseFor(w, 0.5).vx)).toBeLessThan(1);
  });

  it('steers for the opening, not at a brick behind steel', () => {
    const w = setup();
    // A steel deck over the left half with the only brick right above the ball, behind it.
    for (let col = 0; col < 6; col++) setBrick(w, col, 8, brickTypeOf('#'));
    setBrick(w, 1, 5, brickTypeOf('a'));
    const b = riseFor(w, BALL.seek.afterFew + BALL.seek.ramp);
    // Straight up would be into the steel; the way round is to the right.
    expect(b.vx).toBeGreaterThan(20);
  });
});
