// The shared core framework: one state record per world, the hit handler, attack
// timers with telegraphs, the solid-cell footprint in the plasma, brick placement
// and the death sequence. What each core does with these lives in behaviors.ts.
import {
  CORE,
  MAINFRAME,
  STROBE,
  type AttackTiming,
  type CoreDef,
  type DowndraftDef,
  type Rgb,
} from '../../content/bosses';
import { TAU } from '../../engine/math';
import { brickAt, brickLeft, brickTop, setBrick } from '../../sim/bricks';
import { BRICK_H, BRICK_W, CELL, type Ball, type Collider } from '../../sim/types';
import type { World } from '../../sim/world';

export const IDLE = 0;
export const TELL = 1;
export const ACTIVE = 2;

/** A repeating attack: idle until `at`, then a telegraph, then the effect. */
export interface Attack {
  /** Core time (`CoreState.t`) the next telegraph starts. */
  at: number;
  stage: 0 | 1 | 2;
  /** False until the attack is first enabled; arming sets `at` from the timing's `first`. */
  armed: boolean;
  /** True only on the tick the telegraph starts. */
  told: boolean;
  /** True only on the tick the effect starts. */
  fired: boolean;
  /** Seconds into the effect while ACTIVE. */
  t: number;
}

const GUARD_SLOTS = 16;

const states = new WeakMap<World, CoreState>();

/** The world's core record (made by the module's `init`). For the module, its tests and tools. */
export function coreStateOf(w: World): CoreState | undefined {
  return states.get(w);
}

export function attachCoreState(w: World): CoreState {
  const s = createCoreState();
  states.set(w, s);
  return s;
}

export interface CoreState {
  /** null = no core on this level (or it is fully gone). */
  def: CoreDef | null;
  /** False from the killing hit on; the death sequence runs while `dying > 0`. */
  alive: boolean;
  dying: number;
  burstIn: number;
  hp: number;
  phase: number;
  /** Seconds since spawn. */
  t: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  flash: number;
  /** Not hittable and not solid (Strobe between sockets). */
  ghost: boolean;
  collider: Collider;
  solid: boolean;
  solidX: number;
  solidY: number;
  /** Per-ball re-hit guard: ball ids and the world time each last hit. */
  guardId: Int32Array;
  guardT: Float64Array;
  attacks: readonly [Attack, Attack, Attack];
  // --- Per-core scratch; each behavior documents what it uses ---
  /** Sunspot: left column of the brick row being telegraphed. */
  targetCol: number;
  /** Undertow: vortex spin. Mainframe: vent direction. ±1. */
  dir: number;
  /** Undertow: core time of the last spin flip. */
  flipT: number;
  /** Undertow: shutter sets already triggered, and whether one is waiting for free cells. */
  shutterStage: number;
  shutterPending: boolean;
  /** Strobe: current socket, seconds left in the lit/dark state, shockwave time left. */
  socket: number;
  stateT: number;
  shock: number;
  bumpers: readonly [Collider, Collider];
  bumperFlash: Float32Array;
  /** Mainframe: the shield and the lattice indices of the batteries feeding it. */
  shielded: boolean;
  shieldFlash: number;
  batteries: Int16Array;
  batteryCount: number;
}

function makeAttack(): Attack {
  return { at: 0, stage: IDLE, armed: false, told: false, fired: false, t: 0 };
}

function makeCollider(shape: 'box' | 'circle'): Collider {
  return { active: false, shape, x: 0, y: 0, hw: 0, hh: 0, r: 0, kick: 0, onHit: null };
}

function createCoreState(): CoreState {
  const s: CoreState = {
    def: null,
    alive: false,
    dying: 0,
    burstIn: 0,
    hp: 0,
    phase: 0,
    t: 0,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    flash: 0,
    ghost: false,
    collider: makeCollider('box'),
    solid: false,
    solidX: 0,
    solidY: 0,
    guardId: new Int32Array(GUARD_SLOTS),
    guardT: new Float64Array(GUARD_SLOTS),
    attacks: [makeAttack(), makeAttack(), makeAttack()],
    targetCol: 0,
    dir: 1,
    flipT: 0,
    shutterStage: 0,
    shutterPending: false,
    socket: 0,
    stateT: 0,
    shock: 0,
    bumpers: [makeCollider('circle'), makeCollider('circle')],
    bumperFlash: new Float32Array(2),
    shielded: false,
    shieldFlash: 0,
    batteries: new Int16Array(MAINFRAME.maxBatteries),
    batteryCount: 0,
  };
  s.collider.onHit = (w, ball) => hitCore(w, s, ball);
  s.bumpers.forEach((b, i) => {
    b.onHit = (w, _ball, c) => {
      s.bumperFlash[i] = STROBE.bumperFlash;
      w.events.emit('sfx', { id: 'bumper', x: c.x });
    };
  });
  return s;
}

/** Back to "no core". The director has already cleared `world.colliders` and the solid mask. */
export function resetCoreState(s: CoreState): void {
  s.def = null;
  s.alive = false;
  s.dying = 0;
  s.burstIn = 0;
  s.hp = 0;
  s.phase = 0;
  s.t = 0;
  s.flash = 0;
  s.ghost = false;
  s.collider.active = false;
  s.solid = false;
  s.guardId.fill(0);
  s.guardT.fill(-1);
  for (const a of s.attacks) {
    a.at = 0;
    a.stage = IDLE;
    a.armed = a.told = a.fired = false;
    a.t = 0;
  }
  s.targetCol = 0;
  s.dir = 1;
  s.flipT = 0;
  s.shutterStage = 0;
  s.shutterPending = false;
  s.socket = 0;
  s.stateT = 0;
  s.shock = 0;
  for (const b of s.bumpers) b.active = false;
  s.bumperFlash.fill(0);
  s.shielded = false;
  s.shieldFlash = 0;
  s.batteryCount = 0;
}

/** Phase from the hp bar: how many of the def's thresholds the hp fraction has reached. */
export function hpPhase(def: CoreDef, hp: number): number {
  const frac = hp / def.hp;
  let p = 0;
  for (let i = 0; i < def.phases.length; i++) if (frac <= (def.phases[i] as number)) p++;
  return p;
}

function hitCore(w: World, s: CoreState, ball: Ball): void {
  const def = s.def;
  if (!def || !s.alive || s.ghost) return;
  const now = w.time;
  let slot = 0;
  let oldest = Infinity;
  for (let i = 0; i < GUARD_SLOTS; i++) {
    const t = s.guardT[i] as number;
    if (s.guardId[i] === ball.id && t >= 0) {
      if (now - t < CORE.hitGuard) return;
      slot = i;
      break;
    }
    if (t < oldest) {
      oldest = t;
      slot = i;
    }
  }
  s.guardId[slot] = ball.id;
  s.guardT[slot] = now;

  if (s.shielded) {
    s.shieldFlash = MAINFRAME.shieldFlash;
    w.events.emit('sfx', { id: 'steel_hit', x: ball.x });
    return;
  }

  s.hp = Math.max(0, s.hp - (w.run.effects.fire > 0 ? CORE.fireDamage : CORE.damage));
  s.flash = CORE.flash;
  // The puff goes where the ball is: a force inside the solid body would be discarded.
  const dx = ball.x - s.x;
  const dy = ball.y - s.y;
  const d = Math.hypot(dx, dy) || 1;
  const k = CORE.recoil / d;
  w.fluid.addForce(ball.x, ball.y, dx * k, dy * k, CORE.recoilRadius);
  const c = def.dye;
  const q = CORE.recoilDye;
  w.fluid.addDye(ball.x, ball.y, c[0] * q, c[1] * q, c[2] * q, CORE.recoilRadius);
  w.events.emit('bossHit', { id: def.id, hpLeft: s.hp, x: ball.x, y: ball.y });
  w.events.emit('sfx', { id: 'boss_hit', x: s.x });
  if (s.hp <= 0) startDeath(w, s);
}

function startDeath(w: World, s: CoreState): void {
  s.alive = false;
  s.dying = CORE.deathTime;
  s.burstIn = 0;
  s.collider.active = false;
  // Freed first so the bursts have open cells to push on.
  syncSolid(w, s, false);
  w.events.emit('sfx', { id: 'boss_down', x: s.x });
}

/** Runs the death sequence; emits `bossDefeated` once, on its last tick. */
export function updateDeath(w: World, s: CoreState, dt: number): void {
  const def = s.def;
  if (!def) return;
  const f = w.fluid;
  const c = def.dye;
  s.dying -= dt;
  s.burstIn -= dt;
  if (s.dying > 0) {
    if (s.burstIn > 0) return;
    s.burstIn += CORE.deathBurstEvery;
    const x = s.x + w.rng.range(-def.hw, def.hw);
    const y = s.y + w.rng.range(-def.hh, def.hh);
    const a = w.rng.range(0, TAU);
    const q = CORE.deathBurstDye;
    f.addForce(
      x,
      y,
      Math.cos(a) * CORE.deathBurstForce,
      Math.sin(a) * CORE.deathBurstForce,
      CORE.deathBurstRadius,
    );
    // Every other burst is white-hot.
    if (w.rng.chance(0.5)) f.addDye(x, y, q, q, q, CORE.deathBurstRadius);
    else f.addDye(x, y, c[0] * q, c[1] * q, c[2] * q, CORE.deathBurstRadius);
    s.flash = CORE.flash;
    return;
  }
  const n = CORE.deathFinalSplats;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    f.addForce(
      s.x + cx * CORE.deathFinalRing,
      s.y + cy * CORE.deathFinalRing,
      cx * CORE.deathFinalForce,
      cy * CORE.deathFinalForce,
      CORE.deathBurstRadius,
    );
  }
  const q = CORE.deathFinalDye;
  f.addDye(s.x, s.y, 0.5 * q, 0.5 * q, 0.5 * q, CORE.deathFinalRadius * 0.5);
  f.addDye(s.x, s.y, c[0] * q, c[1] * q, c[2] * q, CORE.deathFinalRadius);
  for (const b of s.bumpers) b.active = false;
  const id = def.id;
  s.def = null;
  s.dying = 0;
  w.events.emit('bossDefeated', { id, x: s.x, y: s.y });
}

/**
 * Advances an attack's cycle. While `enabled` is false the attack is parked and
 * re-arms (waits `first` again) when it comes back.
 */
export function tickAttack(a: Attack, now: number, timing: AttackTiming, enabled = true): void {
  a.told = a.fired = false;
  if (!enabled) {
    a.stage = IDLE;
    a.armed = false;
    return;
  }
  if (!a.armed) {
    a.armed = true;
    a.stage = IDLE;
    a.at = now + timing.first;
  }
  if (a.stage === IDLE && now >= a.at) {
    a.stage = TELL;
    a.told = true;
  }
  if (a.stage === TELL && now >= a.at + CORE.telegraph) {
    a.stage = ACTIVE;
    a.fired = true;
  }
  if (a.stage === ACTIVE) {
    a.t = now - a.at - CORE.telegraph;
    if (a.t >= timing.dur) {
      a.stage = IDLE;
      a.at += timing.every;
    }
  }
}

/** The glow that warns of an attack: call every tick of the telegraph. */
export function tellDye(w: World, x: number, y: number, c: Rgb, dt: number): void {
  const q = CORE.telegraphDye * dt;
  w.fluid.addDye(x, y, c[0] * q, c[1] * q, c[2] * q, CORE.telegraphRadius);
}

export function attackSfx(w: World, s: CoreState): void {
  w.events.emit('sfx', { id: 'boss_attack', x: s.x });
}

/** A column of downward force (and dye) just under the body. Call every tick it blows. */
export function downdraft(w: World, s: CoreState, d: DowndraftDef, dt: number): void {
  const def = s.def;
  if (!def) return;
  const y = s.y + def.hh + d.gap;
  const x0 = s.x - ((d.splats - 1) * d.spacing) / 2;
  const fy = d.accel * dt;
  const q = d.dyeRate * dt;
  for (let i = 0; i < d.splats; i++) {
    const x = x0 + i * d.spacing;
    w.fluid.addForce(x, y, 0, fy, d.radius);
    w.fluid.addDye(x, y, d.dye[0] * q, d.dye[1] * q, d.dye[2] * q, d.radius);
  }
}

/** The telegraph for `downdraft`: glow along the nozzle line. */
export function downdraftTell(w: World, s: CoreState, d: DowndraftDef, dt: number): void {
  const def = s.def;
  if (!def) return;
  const y = s.y + def.hh + d.gap;
  tellDye(w, s.x - d.spacing, y, d.dye, dt);
  tellDye(w, s.x + d.spacing, y, d.dye, dt);
}

/**
 * Keeps the body's cells solid in the plasma, snapped to the fluid grid, and
 * touches the mask only when the snapped rect changes.
 */
export function syncSolid(w: World, s: CoreState, want: boolean): void {
  const def = s.def;
  if (!def) return;
  const nx = Math.round((s.x - def.hw) / CELL) * CELL;
  const ny = Math.round((s.y - def.hh) / CELL) * CELL;
  if (s.solid && (!want || nx !== s.solidX || ny !== s.solidY)) {
    w.fluid.setSolidRect(s.solidX, s.solidY, def.hw * 2, def.hh * 2, false);
    s.solid = false;
  }
  if (want && !s.solid) {
    w.fluid.setSolidRect(nx, ny, def.hw * 2, def.hh * 2, true);
    s.solid = true;
    s.solidX = nx;
    s.solidY = ny;
  }
}

/** True when any ball in play touches the rect (with `pad` px of margin). */
export function ballInRect(
  w: World,
  x: number,
  y: number,
  rw: number,
  rh: number,
  pad: number,
): boolean {
  const balls = w.balls.items;
  for (let i = 0; i < w.balls.count; i++) {
    const b = balls[i] as Ball;
    if (!b.active) continue;
    const m = b.r + pad;
    if (b.x > x - m && b.x < x + rw + m && b.y > y - m && b.y < y + rh + m) return true;
  }
  return false;
}

/** True when a ball touches the core's body. */
export function ballInBody(w: World, s: CoreState): boolean {
  const def = s.def;
  if (!def) return false;
  return ballInRect(w, s.x - def.hw, s.y - def.hh, def.hw * 2, def.hh * 2, 1);
}

/**
 * Places a brick unless the cell is taken, a ball is on it, or it would sit in the
 * core's own body. Returns true when the brick went in.
 */
export function placeBrick(
  w: World,
  s: CoreState,
  col: number,
  row: number,
  type: number,
): boolean {
  const def = s.def;
  if (!def || type === 0 || brickAt(w.bricks, col, row) !== 0) return false;
  const x = brickLeft(col);
  const y = brickTop(row);
  // The snapped solid rect can sit up to half a cell off the body, hence the margin.
  const m = CELL / 2;
  if (
    x < s.x + def.hw + m &&
    x + BRICK_W > s.x - def.hw - m &&
    y < s.y + def.hh + m &&
    y + BRICK_H > s.y - def.hh - m
  ) {
    return false;
  }
  if (ballInRect(w, x, y, BRICK_W, BRICK_H, 1)) return false;
  setBrick(w, col, row, type);
  return true;
}
