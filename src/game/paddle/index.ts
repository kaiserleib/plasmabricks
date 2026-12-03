import { PADDLE } from '../../content/paddle';
import { CHROME, CYAN, PINK, VIOLET, WHITE, mix } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { hasSprite } from '../../gfx/sprite';
import { DYE_OUT, rotateDye } from '../../sim/hue';
import { PADDLE_BASE_W, WORLD_W, type Paddle } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

interface PaddleState {
  /** Seconds since anything was emitted. */
  idle: number;
  /** Ran dry; shut until the throttle is released or the reserve is back to `resumeAt`. */
  depleted: boolean;
  /** The value last sent with `plasmaChanged`. */
  sent: number;
}

// Per world, so tools and tests can run several games side by side.
const STATES = new WeakMap<World, PaddleState>();

function stateOf(w: World): PaddleState {
  let s = STATES.get(w);
  if (!s) {
    s = { idle: PADDLE.rechargeDelay, depleted: false, sent: 0 };
    STATES.set(w, s);
  }
  return s;
}

function approach(v: number, target: number, maxStep: number): number {
  const d = target - v;
  return d > maxStep ? v + maxStep : d < -maxStep ? v - maxStep : target;
}

const TAU = Math.PI * 2;
const STICK_ACCEL = PADDLE.maxSpeed / PADDLE.accelTime;
const WIDEN_RATE = (PADDLE.wideW - PADDLE_BASE_W) / PADDLE.widenTime;

function move(w: World, dt: number): void {
  const p = w.paddle;
  const input = w.input;
  p.prevX = p.x;
  p.w = approach(p.w, w.run.effects.wide > 0 ? PADDLE.wideW : PADDLE_BASE_W, WIDEN_RATE * dt);

  const min = p.w / 2;
  const max = WORLD_W - min;
  if (input.targetX !== null) {
    const target = input.targetX < min ? min : input.targetX > max ? max : input.targetX;
    p.x = approach(p.x, target, PADDLE.mouseSpeed * dt);
  } else {
    const mx = input.moveX < -1 ? -1 : input.moveX > 1 ? 1 : input.moveX;
    p.vx = approach(p.vx, mx * PADDLE.maxSpeed, STICK_ACCEL * dt);
    p.x += p.vx * dt;
  }
  if (p.x < min) p.x = min;
  else if (p.x > max) p.x = max;
  // The speed actually travelled: zero against a wall, and right for mouse moves.
  p.vx = (p.x - p.prevX) / dt;
}

/** Decides how much of the requested emission the reserve allows, and bills it. */
function throttle(w: World, s: PaddleState, dt: number): number {
  const p = w.paddle;
  const overcharged = w.run.effects.overcharge > 0;
  let want = w.input.emit;
  if (!(want >= PADDLE.deadzone || want <= -PADDLE.deadzone)) want = 0;
  else if (want > 1) want = 1;
  else if (want < -1) want = -1;

  if (s.depleted && (want === 0 || overcharged || p.energy >= PADDLE.resumeAt)) s.depleted = false;
  const emit = s.depleted ? 0 : want;

  if (emit === 0) {
    s.idle += dt;
    if (s.idle >= PADDLE.rechargeDelay && p.energy < 1) {
      p.energy += PADDLE.recharge * dt;
      if (p.energy > 1) p.energy = 1;
    }
  } else {
    s.idle = 0;
    if (!overcharged) {
      p.energy -= (emit > 0 ? emit * PADDLE.jetDrain : -emit * PADDLE.intakeDrain) * dt;
      if (p.energy <= 0) {
        p.energy = 0;
        s.depleted = true;
        w.events.emit('energyEmpty', {});
        w.events.emit('sfx', { id: 'energy_empty', x: p.x });
      }
    }
  }
  return emit;
}

function announce(w: World, s: PaddleState, emit: number): void {
  if (emit === s.sent) return;
  const d = emit - s.sent;
  if (emit === 0 || s.sent === 0 || emit > 0 !== s.sent > 0 || d >= 0.1 || d <= -0.1) {
    s.sent = emit;
    w.events.emit('plasmaChanged', { emit });
  }
}

function jet(w: World, emit: number, boost: number, dt: number): void {
  const p = w.paddle;
  const J = PADDLE.jet;
  const push = J.accel * Math.pow(emit, J.curve) * boost * dt;
  let lean = p.vx / PADDLE.maxSpeed;
  lean = (lean < -1 ? -1 : lean > 1 ? 1 : lean) * J.lean;
  const sway = Math.sin(w.time * TAU * J.flutterHz[0]) + Math.sin(w.time * TAU * J.flutterHz[1]);
  const fx = push * (lean + sway * 0.5 * J.flutter);
  const fy = -push;

  const lo = J.dyeLow;
  const hi = J.dyeHigh;
  const white = boost > 1 ? J.dyeOvercharge : 0;
  const k = emit * dt;

  const n = Math.max(2, Math.round(p.w / J.spacing) + 1);
  const y = p.y - p.h / 2 - J.lift;
  const x0 = p.x - p.w / 2;
  const stepX = p.w / (n - 1);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * stepX;
    // -1 at the left end, 1 at the right.
    const side = (2 * i) / (n - 1) - 1;
    const heat = emit * (1 - J.edgeCool * side * side);
    w.fluid.addForce(x, y, fx, fy, J.radius);
    rotateDye(
      w.time,
      lo[0] + (hi[0] - lo[0]) * heat + white,
      lo[1] + (hi[1] - lo[1]) * heat + white,
      lo[2] + (hi[2] - lo[2]) * heat + white,
    );
    w.fluid.addDye(x, y, DYE_OUT[0] * k, DYE_OUT[1] * k, DYE_OUT[2] * k, J.dyeRadius);
  }
}

function intake(w: World, strength: number, boost: number, dt: number): void {
  const p = w.paddle;
  const I = PADDLE.intake;
  const pull = I.accel * strength * boost * dt;
  const k = strength * dt;
  const top = p.y - p.h / 2;
  for (let i = 0; i < I.points.length; i++) {
    const pt = I.points[i] as readonly [number, number];
    const inv = pull / Math.hypot(pt[0], pt[1]);
    const x = p.x + pt[0];
    const y = top + pt[1];
    w.fluid.addForce(x, y, -pt[0] * inv, -pt[1] * inv, I.radius);
    w.fluid.addDye(x, y, I.dye[0] * k, I.dye[1] * k, I.dye[2] * k, I.dyeRadius);
  }
}

function update(w: World, dt: number): void {
  const s = stateOf(w);
  move(w, dt);
  const emit = throttle(w, s, dt);
  w.paddle.emit = emit;
  announce(w, s, emit);
  const boost = w.run.effects.overcharge > 0 ? PADDLE.overchargeForce : 1;
  if (emit > 0) jet(w, emit, boost, dt);
  else if (emit < 0) intake(w, -emit, boost, dt);
}

// --- Drawing ---

const GLOW_STEPS = 8;
/** Nozzle strip color by throttle: cyan at a whisper to hot pink at full. */
const JET_GLOW: string[] = [];
for (let i = 0; i <= GLOW_STEPS; i++) JET_GLOW.push(mix(CYAN.light, PINK.light, i / GLOW_STEPS));
const INTAKE_GLOW = VIOLET.light;
const DRY_GLOW = CHROME.dark;

/** Sprite rows: 2 px of nozzle strip above the 6 px body, which is the hitbox. */
const NOZZLE_H = 2;
const CAP_W = 6;

function drawBody(r: Renderer, p: Paddle, left: number, width: number): void {
  if (!hasSprite('paddle_l')) {
    r.rect(left, p.y - p.h / 2, width, p.h, CHROME.base);
    r.rect(left, p.y - p.h / 2 - NOZZLE_H, width, NOZZLE_H, CYAN.base);
    return;
  }
  // Sprites are center-anchored and 8 px tall; shift up so the body covers the hitbox.
  const cy = p.y - NOZZLE_H / 2;
  r.sprite('paddle_l', left + CAP_W / 2, cy);
  for (let x = CAP_W; x < width - CAP_W; x++) r.sprite('paddle_m', left + x, cy);
  r.sprite('paddle_r', left + width - CAP_W / 2, cy);
}

function draw(w: World, r: Renderer, alpha: number): void {
  const p = w.paddle;
  const width = Math.round(p.w);
  const left = Math.round(p.prevX + (p.x - p.prevX) * alpha - width / 2);
  drawBody(r, p, left, width);

  const top = p.y - p.h / 2 - NOZZLE_H;
  const stripX = left + CAP_W - 2;
  const stripW = width - 2 * (CAP_W - 2);
  const ctx = r.ctx;
  const a = p.emit < 0 ? -p.emit : p.emit;
  if (a === 0) {
    // Out of plasma with the throttle held: the strip goes dark and flickers.
    if (stateOf(w).depleted && (w.tick & 4) === 0) r.rect(stripX, top, stripW, NOZZLE_H, DRY_GLOW);
    return;
  }
  const color = p.emit > 0 ? (JET_GLOW[Math.round(a * GLOW_STEPS)] as string) : INTAKE_GLOW;
  ctx.globalAlpha = 0.45 + 0.55 * a;
  r.rect(stripX, top, stripW, NOZZLE_H, color);
  ctx.globalAlpha = 0.6 * a;
  r.rect(stripX + 1, top - 1, stripW - 2, 1, color);
  if (a > 0.5) {
    ctx.globalAlpha = (a - 0.5) * 1.8;
    r.rect(stripX + 2, top + (p.emit > 0 ? 0 : 1), stripW - 4, 1, WHITE);
  }
  ctx.globalAlpha = 1;
}

/** Moves the paddle from `world.input` and breathes plasma into `world.fluid`. */
export const paddleModule: GameModule = {
  name: 'paddle',
  init(w) {
    const s = stateOf(w);
    w.events.on('levelStarted', () => {
      w.paddle.energy = 1;
      s.depleted = false;
      s.idle = PADDLE.rechargeDelay;
      // The scene silences the whoosh over the results screen; a throttle still held
      // into the next level has to be announced again.
      s.sent = 0;
    });
  },
  systems: [{ name: 'paddle', update }],
  layers: [{ name: 'paddle', z: 50, draw }],
};
