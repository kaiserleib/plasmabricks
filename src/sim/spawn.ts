import { BALL_R, type Ball, type Capsule, type CapsuleKind } from './types';
import type { World } from './world';

/** A ball in flight. Returns null when the pool is full. */
export function spawnBall(w: World, x: number, y: number, vx: number, vy: number): Ball | null {
  const b = w.balls.spawn();
  if (!b) return null;
  b.id = w.nextId();
  b.x = b.prevX = x;
  b.y = b.prevY = y;
  b.vx = vx;
  b.vy = vy;
  b.r = BALL_R;
  b.stuck = false;
  b.stuckDx = 0;
  b.age = 0;
  return b;
}

/** A ball riding the paddle until it is served. */
export function spawnStuckBall(w: World): Ball | null {
  const p = w.paddle;
  const b = spawnBall(w, p.x, p.y - p.h / 2 - BALL_R, 0, 0);
  if (b) b.stuck = true;
  return b;
}

export function spawnCapsule(w: World, kind: CapsuleKind, x: number, y: number): Capsule | null {
  const c = w.capsules.spawn();
  if (!c) return null;
  c.id = w.nextId();
  c.x = c.prevX = x;
  c.y = c.prevY = y;
  c.vx = 0;
  c.vy = 0;
  c.r = 6;
  c.kind = kind;
  c.t = 0;
  w.events.emit('capsuleSpawned', { capsule: c });
  return c;
}
