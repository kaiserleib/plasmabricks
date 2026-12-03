import { BALL } from '../../content/ball';
import { BRICKS } from '../../content/bricks';
import { TUNING } from '../../content/tuning';
import { clamp } from '../../engine/math';
import { CYAN, ORANGE, WHITE } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { hasSprite } from '../../gfx/sprite';
import { brickAt, brickLeft, brickTop, colAt, damageBrick, rowAt } from '../../sim/bricks';
import {
  BRICK_COLS,
  BRICK_H,
  BRICK_ROWS,
  BRICK_W,
  WORLD_H,
  WORLD_W,
  type Ball,
  type Collider,
} from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

const DEG = Math.PI / 180;
const EDGE_ANGLE = BALL.edgeAngle * DEG;
const SERVE_LEAN = BALL.serveLean * DEG;
const BARRIER_Y = WORLD_H - BALL.barrierInset;
/** Brick push-out passes per sub-step; a ball touches at most 4 cells. */
const RESOLVE_PASSES = 4;

/** Per-ball state that is not part of the Ball contract. Keyed by the pooled object. */
interface Extra {
  id: number;
  stall: number;
  trailX: Float32Array;
  trailY: Float32Array;
  trailN: number;
}

const extras = new WeakMap<Ball, Extra>();

function extraOf(b: Ball): Extra {
  let e = extras.get(b);
  if (!e) {
    e = {
      id: -1,
      stall: 0,
      trailX: new Float32Array(BALL.trailLength),
      trailY: new Float32Array(BALL.trailLength),
      trailN: 0,
    };
    extras.set(b, e);
  }
  // Pool slots are recycled: a new id means a new ball.
  if (e.id !== b.id) {
    e.id = b.id;
    e.stall = 0;
    e.trailN = 0;
  }
  return e;
}

/** Seconds since anything was broken, per world: drives the seek. */
const dry = new WeakMap<World, { t: number; core: boolean }>();

let seekX = 0;
let seekY = 0;

/** Steel on the straight line between two points: a target behind it is no use to steer at. */
function walled(w: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const g = w.bricks;
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (BRICK_H / 2));
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const def = BRICKS[brickAt(g, colAt(x0 + (x1 - x0) * k), rowAt(y0 + (y1 - y0) * k))];
    if (def?.indestructible) return true;
  }
  return false;
}

/** How much farther away a brick behind steel counts, px²: any brick in plain view wins. */
const WALLED = 1e7;

/**
 * Finds the nearest destructible brick, preferring one with no steel in the way, or
 * failing that a core's body. Fills `seekX/Y`.
 */
function findSeekTarget(w: World, b: Ball): boolean {
  const g = w.bricks;
  let best = Infinity;
  // A core that has been hurt is open, and it is the level: go for it before its bricks.
  if (dry.get(w)?.core) {
    for (let i = 0; i < w.colliders.length; i++) {
      const c = w.colliders[i] as Collider;
      if (!c.active || c.shape !== 'box') continue;
      const d = (c.x - b.x) * (c.x - b.x) + (c.y - b.y) * (c.y - b.y);
      if (d < best) {
        best = d;
        seekX = c.x;
        seekY = c.y;
      }
    }
    if (best < Infinity) return true;
  }
  if (g.remaining > 0) {
    for (let row = 0; row < BRICK_ROWS; row++) {
      for (let col = 0; col < BRICK_COLS; col++) {
        const def = BRICKS[g.type[col + row * BRICK_COLS] as number];
        if (!def || def.indestructible) continue;
        const x = brickLeft(col) + BRICK_W / 2;
        const y = brickTop(row) + BRICK_H / 2;
        let d = (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y);
        if (d >= best) continue;
        if (walled(w, b.x, b.y, x, y)) d += WALLED;
        if (d < best) {
          best = d;
          seekX = x;
          seekY = y;
        }
      }
    }
    // Every brick is behind steel: head for an opening that has the nearest one in view.
    if (best >= WALLED) {
      const tx = seekX;
      const ty = seekY;
      let via = Infinity;
      for (let row = 0; row < BRICK_ROWS; row++) {
        for (let col = 0; col < BRICK_COLS; col++) {
          if (g.type[col + row * BRICK_COLS] !== 0) continue;
          const x = brickLeft(col) + BRICK_W / 2;
          const y = brickTop(row) + BRICK_H / 2;
          const d = Math.hypot(x - b.x, y - b.y) + Math.hypot(x - tx, y - ty);
          if (d >= via || walled(w, b.x, b.y, x, y) || walled(w, x, y, tx, ty)) continue;
          via = d;
          seekX = x;
          seekY = y;
        }
      }
    }
  } else {
    for (let i = 0; i < w.colliders.length; i++) {
      const c = w.colliders[i] as Collider;
      if (!c.active || c.shape !== 'box') continue;
      const d = (c.x - b.x) * (c.x - b.x) + (c.y - b.y) * (c.y - b.y);
      if (d < best) {
        best = d;
        seekX = c.x;
        seekY = c.y;
      }
    }
  }
  return best < Infinity;
}

/** Turns the ball's velocity toward the seek target by at most `maxTurn` radians. */
function seek(w: World, b: Ball, maxTurn: number): void {
  if (!findSeekTarget(w, b)) return;
  const tx = seekX - b.x;
  const ty = seekY - b.y;
  // Signed angle from the velocity to the target direction.
  const cross = b.vx * ty - b.vy * tx;
  const dot = b.vx * tx + b.vy * ty;
  let a = Math.atan2(cross, dot);
  if (a > maxTurn) a = maxTurn;
  else if (a < -maxTurn) a = -maxTurn;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const vx = b.vx * cos - b.vy * sin;
  b.vy = b.vx * sin + b.vy * cos;
  b.vx = vx;
}

/** The speed the ball relaxes to: the level's, scaled down while `slow` runs. */
export function baseSpeed(w: World): number {
  const s = w.level?.ballSpeed ?? BALL.defaultSpeed;
  return w.run.effects.slow > 0 ? s * BALL.slowFactor : s;
}

/** True while `b` is still the same ball in flight; events may release, catch or recycle it. */
function flying(b: Ball, id: number): boolean {
  return b.active && b.id === id && !b.stuck;
}

/** Sets an upward velocity of `speed` along (vx, -|vy|), no flatter than `minDeg` from horizontal. */
function aimUp(b: Ball, vx: number, vy: number, speed: number, minDeg: number): void {
  const minSin = Math.sin(minDeg * DEG);
  const len = Math.hypot(vx, vy);
  let nx = len > 0 ? vx / len : 0;
  let ny = len > 0 ? -Math.abs(vy) / len : -1;
  if (-ny < minSin) {
    ny = -minSin;
    nx = (nx < 0 ? -1 : 1) * Math.sqrt(1 - minSin * minSin);
  }
  b.vx = nx * speed;
  b.vy = ny * speed;
}

function serve(w: World, b: Ball): void {
  const p = w.paddle;
  const speed = baseSpeed(w);
  let angle = clamp(b.stuckDx / (p.w / 2), -1, 1) * EDGE_ANGLE;
  let vx = Math.sin(angle) * speed + p.vx * BALL.paddleVxShare;
  if (Math.abs(vx) < 1) {
    // Straight up from dead center is the one serve that repeats itself.
    angle = w.rng.chance(0.5) ? SERVE_LEAN : -SERVE_LEAN;
    vx = Math.sin(angle) * speed;
  }
  aimUp(b, vx, Math.cos(angle) * speed, speed, BALL.minAngle);
  b.stuck = false;
  w.events.emit('ballServed', { ball: b });
  w.events.emit('sfx', { id: 'serve', x: b.x });
}

function ride(w: World, b: Ball): void {
  const p = w.paddle;
  const hw = p.w / 2;
  b.stuckDx = clamp(b.stuckDx, -hw, hw);
  b.x = clamp(p.x + b.stuckDx, b.r, WORLD_W - b.r);
  b.y = p.y - p.h / 2 - b.r;
  b.vx = 0;
  b.vy = 0;
  // A ball caught mid-play is let go when the catch effect runs out; only the serve waits.
  const expired = w.phase === 'play' && w.run.effects.catch <= 0;
  if (w.input.launch || w.input.emit > BALL.serveEmit || expired) serve(w, b);
}

// --- Brick lattice ---------------------------------------------------------

let hitCol = 0;
let hitRow = 0;
/** Closest point of the hit cell to the ball center. */
let hitPx = 0;
let hitPy = 0;
let hitD2 = 0;

/** Finds the brick cell a circle penetrates deepest. Fills the `hit*` scratch. */
function findBrickHit(w: World, x: number, y: number, r: number): boolean {
  const g = w.bricks;
  const c0 = colAt(x - r);
  const c1 = colAt(x + r);
  const r0 = rowAt(y - r);
  const r1 = rowAt(y + r);
  let best = r * r;
  let found = false;
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      if (brickAt(g, col, row) === 0) continue;
      const left = brickLeft(col);
      const top = brickTop(row);
      const px = clamp(x, left, left + BRICK_W);
      const py = clamp(y, top, top + BRICK_H);
      const d2 = (x - px) * (x - px) + (y - py) * (y - py);
      if (d2 >= best) continue;
      best = d2;
      found = true;
      hitCol = col;
      hitRow = row;
      hitPx = px;
      hitPy = py;
      hitD2 = d2;
    }
  }
  return found;
}

/** Contact normal of the last hit, pointing from the surface to the ball. */
let nx = 0;
let ny = 0;

/**
 * Moves the ball out of the cell found by `findBrickHit` and sets the normal.
 * A center that is inside the cell (a brick appeared on top of the ball) leaves
 * through the nearest face that opens onto free space.
 */
function pushOutOfBrick(w: World, b: Ball): void {
  const out = b.r + BALL.skin;
  if (hitD2 > 1e-12) {
    const d = Math.sqrt(hitD2);
    nx = (b.x - hitPx) / d;
    ny = (b.y - hitPy) / d;
    b.x = hitPx + nx * out;
    b.y = hitPy + ny * out;
    return;
  }
  const g = w.bricks;
  const left = brickLeft(hitCol);
  const top = brickTop(hitRow);
  // Down is the fallback: the lattice always ends in open field below.
  let best = Infinity;
  nx = 0;
  ny = 1;
  if (brickAt(g, hitCol, hitRow + 1) === 0) best = top + BRICK_H - b.y;
  if (brickAt(g, hitCol, hitRow - 1) === 0 && b.y - top < best) {
    best = b.y - top;
    nx = 0;
    ny = -1;
  }
  if (hitCol > 0 && brickAt(g, hitCol - 1, hitRow) === 0 && b.x - left < best) {
    best = b.x - left;
    nx = -1;
    ny = 0;
  }
  if (
    hitCol < BRICK_COLS - 1 &&
    brickAt(g, hitCol + 1, hitRow) === 0 &&
    left + BRICK_W - b.x < best
  ) {
    nx = 1;
    ny = 0;
  }
  if (nx !== 0) b.x = nx < 0 ? left - out : left + BRICK_W + out;
  else b.y = ny < 0 ? top - out : top + BRICK_H + out;
}

/** Corner hits bounce on the dominant axis of the normal, if the ball is moving into it. */
function reflectAxis(b: Ball): void {
  const intoX = b.vx * nx < 0;
  const intoY = b.vy * ny < 0;
  if (Math.abs(nx) > Math.abs(ny)) {
    if (intoX) b.vx = -b.vx;
    else if (intoY) b.vy = -b.vy;
  } else if (intoY) b.vy = -b.vy;
  else if (intoX) b.vx = -b.vx;
}

/** Returns false when the ball stopped flying (an event handler took it away). */
function resolveBricks(w: World, b: Ball, id: number): boolean {
  for (let pass = 0; pass < RESOLVE_PASSES; pass++) {
    if (!findBrickHit(w, b.x, b.y, b.r)) return true;
    const col = hitCol;
    const row = hitRow;
    if (w.run.effects.fire > 0) {
      // Fire burns everything it touches, so it can never come to rest inside a brick.
      damageBrick(w, col, row, 9, 'fire', b);
      if (!flying(b, id)) return false;
      if (brickAt(w.bricks, col, row) === 0) continue;
      if (!findBrickHit(w, b.x, b.y, b.r)) return true;
      pushOutOfBrick(w, b);
      reflectAxis(b);
      continue;
    }
    pushOutOfBrick(w, b);
    reflectAxis(b);
    // One brick damaged per sub-step; later passes only keep the ball out of its neighbours.
    if (pass === 0) {
      damageBrick(w, col, row, 1, 'ball', b);
      if (!flying(b, id)) return false;
    }
  }
  return true;
}

// --- Colliders -------------------------------------------------------------

function resolveCollider(w: World, b: Ball, c: Collider, id: number): boolean {
  let px: number;
  let py: number;
  let surface: number;
  if (c.shape === 'circle') {
    px = c.x;
    py = c.y;
    surface = c.r;
  } else {
    px = clamp(b.x, c.x - c.hw, c.x + c.hw);
    py = clamp(b.y, c.y - c.hh, c.y + c.hh);
    surface = 0;
  }
  const dx = b.x - px;
  const dy = b.y - py;
  const d2 = dx * dx + dy * dy;
  const reach = surface + b.r;
  if (d2 >= reach * reach) return true;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nx = dx / d;
    ny = dy / d;
  } else if (c.shape === 'circle') {
    nx = 0;
    ny = 1;
  } else {
    // Center inside the box: leave through the nearest face.
    const ox = c.hw - Math.abs(b.x - c.x);
    const oy = c.hh - Math.abs(b.y - c.y);
    if (ox < oy) {
      nx = b.x < c.x ? -1 : 1;
      ny = 0;
      px = c.x + nx * c.hw;
    } else {
      nx = 0;
      ny = b.y < c.y ? -1 : 1;
      py = c.y + ny * c.hh;
    }
  }
  const cx = px + nx * surface;
  const cy = py + ny * surface;
  b.x = cx + nx * (b.r + BALL.skin);
  b.y = cy + ny * (b.r + BALL.skin);
  const vn = b.vx * nx + b.vy * ny;
  // Moving apart already (a boss drifted into the ball): separated, but not a hit.
  if (vn >= 0) return true;
  b.vx += (c.kick - 2 * vn) * nx;
  b.vy += (c.kick - 2 * vn) * ny;
  c.onHit?.(w, b, c);
  w.events.emit('ballCollider', { ball: b, x: cx, y: cy });
  return flying(b, id);
}

// --- One sub-step ----------------------------------------------------------

function hitWalls(w: World, b: Ball): void {
  let hit = false;
  if (b.x < b.r) {
    b.x = b.r;
    if (b.vx < 0) {
      b.vx = -b.vx;
      hit = true;
    }
  } else if (b.x > WORLD_W - b.r) {
    b.x = WORLD_W - b.r;
    if (b.vx > 0) {
      b.vx = -b.vx;
      hit = true;
    }
  }
  if (b.y < b.r) {
    b.y = b.r;
    if (b.vy < 0) {
      b.vy = -b.vy;
      hit = true;
    }
  }
  if (!hit) return;
  w.events.emit('ballWall', { ball: b, x: b.x, y: b.y });
  w.events.emit('sfx', { id: 'wall_hit', x: b.x });
}

function hitPaddle(w: World, b: Ball, startY: number): boolean {
  const p = w.paddle;
  const top = p.y - p.h / 2;
  const hw = p.w / 2;
  if (b.vy <= 0 || b.y + b.r < top || startY + b.r > top + BALL.paddleGrace) return false;
  const dx = b.x - p.x;
  if (Math.abs(dx) > hw + b.r) return false;
  b.y = top - b.r;
  if (w.run.effects.catch > 0) {
    b.stuck = true;
    b.stuckDx = clamp(dx, -hw, hw);
    b.vx = 0;
    b.vy = 0;
  } else {
    const speed = Math.hypot(b.vx, b.vy);
    const angle = clamp(dx / hw, -1, 1) * EDGE_ANGLE;
    aimUp(
      b,
      Math.sin(angle) * speed + p.vx * BALL.paddleVxShare,
      Math.cos(angle) * speed,
      speed,
      BALL.minBounceAngle,
    );
  }
  w.events.emit('ballPaddle', { ball: b });
  w.events.emit('sfx', { id: 'paddle_hit', x: b.x });
  w.events.emit('haptic', { kind: 'light' });
  return true;
}

function activeBalls(w: World): number {
  const items = w.balls.items;
  let n = 0;
  for (let i = 0; i < w.balls.count; i++) if ((items[i] as Ball).active) n++;
  return n;
}

/** Returns false when the ball left play. */
function hitFloor(w: World, b: Ball): boolean {
  const fx = w.run.effects;
  if (fx.barrier > 0 && b.vy > 0 && b.y >= BARRIER_Y) {
    b.y = BARRIER_Y;
    b.vy = -b.vy;
    fx.barrier--;
    w.events.emit('barrierSaved', { x: b.x });
    w.events.emit('sfx', { id: 'barrier_save', x: b.x });
    return true;
  }
  if (b.y <= WORLD_H + b.r) return true;
  w.balls.release(b);
  w.events.emit('ballLost', { x: b.x, left: activeBalls(w) });
  w.events.emit('sfx', { id: 'ball_lost', x: b.x });
  return false;
}

function insideWalls(b: Ball): boolean {
  return b.x >= b.r && b.x <= WORLD_W - b.r && b.y >= b.r;
}

/** Advances the ball by `t` seconds (at most one radius). False when it stopped flying. */
function subStep(w: World, b: Ball, t: number, id: number): boolean {
  const startX = b.x;
  const startY = b.y;
  b.x += b.vx * t;
  b.y += b.vy * t;

  // Colliders first: they may move, so walls and bricks get the last word.
  const colliders = w.colliders;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i] as Collider;
    if (c.active && !resolveCollider(w, b, c, id)) return false;
  }
  hitWalls(w, b);
  if (!flying(b, id)) return false;
  if (!resolveBricks(w, b, id)) return false;
  hitWalls(w, b);
  if (!flying(b, id)) return false;

  // Squeezed (a collider pressed the ball into bricks): back to where it was safe.
  if (
    (!insideWalls(b) || findBrickHit(w, b.x, b.y, b.r)) &&
    !findBrickHit(w, startX, startY, b.r)
  ) {
    b.x = startX;
    b.y = startY;
    b.vx = -b.vx;
    b.vy = -b.vy;
  }

  if (hitPaddle(w, b, startY) && !flying(b, id)) return false;
  return hitFloor(w, b) && flying(b, id);
}

// --- Per tick --------------------------------------------------------------

function fly(w: World, b: Ball, dt: number): void {
  const ex = extraOf(b);
  const id = b.id;
  const fluid = w.fluid;
  const base = baseSpeed(w);

  // Still plasma must not brake the ball (it would sit at the bottom of the speed
  // band forever), so the ball's own share of the drag fades out with the flow.
  const u = fluid.sampleU(b.x, b.y);
  const v = fluid.sampleV(b.x, b.y);
  const vx0 = b.vx;
  const vy0 = b.vy;
  const pull = BALL.drag * dt;
  const grip = Math.min(1, Math.hypot(u, v) / BALL.gripFlow);

  // The nozzle's blast acts on the ball itself. The plasma alone shoulders a falling
  // ball aside (the head of a plume spreads), which reads as the jet failing; in the
  // cone the blast wins and the plasma's sideways shove is held back.
  const p = w.paddle;
  let hold = 0;
  if (p.emit > 0) {
    const L = BALL.jetLift;
    const h = p.y - p.h / 2 - b.y;
    const side = Math.abs(b.x - p.x) - p.w / 2;
    const edge = L.margin + h * L.spread;
    if (h > 0 && h < L.reach && side < edge) {
      const boost = w.run.effects.overcharge > 0 ? L.overcharge : 1;
      // Full strength over the paddle, fading to nothing at the cone's edge and its top.
      const k = (side > 0 ? 1 - side / edge : 1) * (1 - h / L.reach);
      const e = Math.pow(p.emit, L.curve);
      b.vy -= L.accel * e * boost * k * dt;
      hold = Math.min(1, k * e * L.hold);
    }
  }
  b.vx += (u - b.vx * grip) * pull * (1 - hold);
  b.vy += (v - b.vy * grip) * pull;

  const since = dry.get(w)?.t ?? 0;
  // Only on the way up: a falling ball is the player's to deal with.
  // The fewer bricks are left, the sooner it starts: the endgame is where levels drag.
  const few = w.bricks.remaining <= BALL.seek.few;
  const after = few ? BALL.seek.afterFew : BALL.seek.after;
  if (since > after && b.vy < 0 && b.y < BALL.seek.maxY) {
    seek(w, b, Math.min(1, (since - after) / BALL.seek.ramp) * BALL.seek.turn * dt);
  }

  let speed = Math.hypot(b.vx, b.vy);
  if (speed < 1e-6) {
    b.vx = 0;
    b.vy = -1;
    speed = 1;
  }
  // The floor of the band gives way to anything braking the ball: snapping a slowed
  // ball back to it would undo every push against its motion, and a jet could then
  // only ever turn a falling ball sideways, never stop it.
  const lo = base * TUNING.ballSpeedMin;
  const braked = (b.vx - vx0) * vx0 + (b.vy - vy0) * vy0 < 0;
  let target =
    speed >= lo
      ? Math.min(speed, base * TUNING.ballSpeedMax)
      : braked
        ? speed
        : Math.min(lo, speed + BALL.minRecover * dt);
  // A slowed ball gets its pace back quicker than a fast one sheds it, unless it is being braked.
  const relax = target < base && !braked ? BALL.relaxUp : BALL.relax;
  target += (base - target) * (1 - Math.exp(-relax * dt));

  if (Math.abs(b.vy) * (target / speed) < BALL.stallVy) ex.stall += dt;
  else ex.stall = 0;
  if (ex.stall >= BALL.stallTime) {
    ex.stall = 0;
    b.vy = (b.y < BALL.stallMidY ? 1 : -1) * BALL.stallKick * speed;
    speed = Math.hypot(b.vx, b.vy);
  }
  b.vx *= target / speed;
  b.vy *= target / speed;

  const stir = BALL.stir * dt;
  fluid.addForce(b.x, b.y, b.vx * stir, b.vy * stir, BALL.stirRadius);
  const dye = BALL.trailDye * dt;
  fluid.addDye(b.x, b.y, dye, dye, dye, BALL.trailDyeRadius);

  let remaining = dt;
  for (let k = 0; k < BALL.maxSubSteps && remaining > 1e-9; k++) {
    const v = Math.hypot(b.vx, b.vy);
    const t = v > 0 ? Math.min(remaining, (b.r * BALL.subStep) / v) : remaining;
    remaining -= t;
    if (!subStep(w, b, t, id)) return;
  }

  if (w.tick % BALL.trailEvery === 0) {
    const last = Math.min(ex.trailN, BALL.trailLength - 1);
    for (let i = last; i > 0; i--) {
      ex.trailX[i] = ex.trailX[i - 1] as number;
      ex.trailY[i] = ex.trailY[i - 1] as number;
    }
    ex.trailX[0] = b.prevX;
    ex.trailY[0] = b.prevY;
    ex.trailN = last + 1;
  }
}

function update(w: World, dt: number): void {
  const live = w.phase === 'serve' || w.phase === 'play';
  const d = dry.get(w);
  if (d && w.phase === 'play') d.t += dt;
  const items = w.balls.items;
  // Balls spawned during the walk (prisms, multiball) land past `n` and start next tick.
  const n = w.balls.count;
  for (let i = 0; i < n; i++) {
    const b = items[i] as Ball;
    if (!b.active) continue;
    b.prevX = b.x;
    b.prevY = b.y;
    if (!live) continue;
    b.age += dt;
    if (b.stuck) {
      extraOf(b).trailN = 0;
      ride(w, b);
    } else fly(w, b, dt);
  }
}

function draw(w: World, r: Renderer, alpha: number): void {
  const fire = w.run.effects.fire > 0;
  const id = fire ? 'ball_fire' : 'ball';
  const sprite = hasSprite(id);
  const items = w.balls.items;
  for (let i = 0; i < w.balls.count; i++) {
    const b = items[i] as Ball;
    if (!b.active) continue;
    const frame = fire ? Math.floor(b.age / BALL.fireFrameTime) % 2 : 0;
    const ex = extras.get(b);
    if (ex && ex.id === b.id && !b.stuck) {
      for (let k = ex.trailN - 1; k >= 0; k--) {
        const tx = ex.trailX[k] as number;
        const ty = ex.trailY[k] as number;
        if (sprite) {
          r.sprite(id, tx, ty, { frame, alpha: BALL.trailAlpha * (1 - k / BALL.trailLength) });
        } else if (k < 2) {
          r.circle(tx, ty, b.r - 1 - k, fire ? ORANGE.dark : CYAN.dark, true);
        }
      }
    }
    const x = b.prevX + (b.x - b.prevX) * alpha;
    const y = b.prevY + (b.y - b.prevY) * alpha;
    if (sprite) r.sprite(id, x, y, { frame });
    else r.circle(x, y, b.r, fire ? ORANGE.base : WHITE, true);
  }
}

export const ballModule: GameModule = {
  name: 'ball',
  init(w) {
    const d = { t: 0, core: false };
    dry.set(w, d);
    const wet = (): void => {
      d.t = 0;
    };
    w.events.on('brickDestroyed', wet);
    w.events.on('brickHit', (e) => {
      // Steel doesn't count: a ball rattling in a steel pocket is exactly the drag to end.
      if (e.hpLeft >= 0) d.t = 0;
    });
    w.events.on('bossHit', () => {
      d.t = 0;
      d.core = true;
    });
    w.events.on('bossDefeated', () => {
      d.core = false;
    });
    w.events.on('levelStarted', () => {
      d.t = 0;
      d.core = false;
    });
    w.events.on('lifeLost', wet);
  },
  systems: [{ name: 'ball', update }],
  layers: [{ name: 'balls', z: 60, draw }],
};
