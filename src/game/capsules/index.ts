import { BRICKS } from '../../content/bricks';
import { CAPSULE_DEFS, CAPSULES, TIMED_EFFECTS, type CapsuleDef } from '../../content/capsules';
import { TUNING } from '../../content/tuning';
import type { GameEvents } from '../../engine/events';
import type { Renderer } from '../../gfx/renderer';
import { hasSprite } from '../../gfx/sprite';
import { spawnBall, spawnCapsule } from '../../sim/spawn';
import { WORLD_H, WORLD_W, type Ball, type Capsule, type CapsuleKind } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

const HW = CAPSULES.w / 2;
const HH = CAPSULES.h / 2;

const DEF_BY_KIND = new Map<CapsuleKind, CapsuleDef>(CAPSULE_DEFS.map((d) => [d.kind, d]));
const SPRITE_ID = new Map<CapsuleKind, string>(
  CAPSULE_DEFS.map((d) => [d.kind, `capsule_${d.kind}`]),
);

function eligible(w: World, kind: CapsuleKind): boolean {
  if (kind === 'barrier') return w.run.effects.barrier <= 0;
  if (kind === 'life') return w.run.lives < TUNING.maxLives;
  return true;
}

/** Weighted pick over the kinds that make sense to drop right now. */
export function pickCapsuleKind(w: World): CapsuleKind {
  let total = 0;
  for (let i = 0; i < CAPSULE_DEFS.length; i++) {
    const d = CAPSULE_DEFS[i] as CapsuleDef;
    if (eligible(w, d.kind)) total += d.weight;
  }
  let roll = w.rng.next() * total;
  let last: CapsuleKind = 'multiball';
  for (let i = 0; i < CAPSULE_DEFS.length; i++) {
    const d = CAPSULE_DEFS[i] as CapsuleDef;
    if (!eligible(w, d.kind)) continue;
    last = d.kind;
    roll -= d.weight;
    if (roll < 0) return d.kind;
  }
  return last;
}

function fallingCount(w: World): number {
  const items = w.capsules.items;
  let n = 0;
  for (let i = 0; i < w.capsules.count; i++) if ((items[i] as Capsule).active) n++;
  return n;
}

function onBrickDestroyed(w: World, e: GameEvents['brickDestroyed']): void {
  if (w.phase !== 'play') return;
  const falling = fallingCount(w);
  // Checked up front so a full pool never counts as a dropped spawn.
  if (falling >= TUNING.maxCapsules) return;
  if (BRICKS[e.type]?.special !== 'cache') {
    if (falling >= CAPSULES.maxFalling) return;
    if (!w.rng.chance(w.level?.capsuleRate ?? CAPSULES.defaultRate)) return;
  }
  if (spawnCapsule(w, pickCapsuleKind(w), e.x, e.y)) {
    w.events.emit('sfx', { id: 'capsule_drop', x: e.x });
  }
}

function clearEffects(w: World): void {
  const fx = w.run.effects;
  fx.wide = 0;
  fx.overcharge = 0;
  fx.slow = 0;
  fx.fire = 0;
  fx.catch = 0;
  fx.barrier = 0;
}

const SPREAD = (CAPSULES.multiballSpread * Math.PI) / 180;
const SPREAD_COS = Math.cos(SPREAD);
const SPREAD_SIN = Math.sin(SPREAD);

function multiball(w: World): void {
  const balls = w.balls;
  // Balls spawned here land past `n`, so clones are not cloned again.
  const n = balls.count;
  for (let i = 0; i < n; i++) {
    const b = balls.items[i] as Ball;
    if (!b.active || b.stuck) continue;
    for (let s = -1; s <= 1; s += 2) {
      if (balls.count >= TUNING.maxBalls) return;
      const sin = SPREAD_SIN * s;
      spawnBall(w, b.x, b.y, b.vx * SPREAD_COS - b.vy * sin, b.vx * sin + b.vy * SPREAD_COS);
    }
  }
}

/** Grants a capsule's effect. Exported so tests and debug tools can hand out effects. */
export function applyCapsule(w: World, kind: CapsuleKind): void {
  const fx = w.run.effects;
  switch (kind) {
    case 'multiball':
      multiball(w);
      return;
    case 'barrier':
      fx.barrier = 1;
      return;
    case 'life':
      w.run.lives = Math.min(w.run.lives + 1, TUNING.maxLives);
      w.events.emit('sfx', { id: 'extra_life' });
      return;
    default:
      fx[kind] = (DEF_BY_KIND.get(kind) as CapsuleDef).duration;
      if (kind === 'overcharge') w.paddle.energy = 1;
      w.events.emit('effectStarted', { kind });
  }
}

function collect(w: World, c: Capsule): void {
  w.capsules.release(c);
  w.events.emit('capsuleCollected', { kind: c.kind, x: c.x, y: c.y });
  w.events.emit('sfx', { id: 'capsule_get', x: c.x });
  w.events.emit('haptic', { kind: 'light' });
  applyCapsule(w, c.kind);
}

function tickTimers(w: World, dt: number): void {
  const fx = w.run.effects;
  for (let i = 0; i < TIMED_EFFECTS.length; i++) {
    const kind = TIMED_EFFECTS[i] as (typeof TIMED_EFFECTS)[number];
    const t = fx[kind];
    if (t <= 0) continue;
    if (t - dt > 0) {
      fx[kind] = t - dt;
      continue;
    }
    fx[kind] = 0;
    w.events.emit('effectEnded', { kind });
    w.events.emit('sfx', { id: 'effect_end' });
  }
}

function update(w: World, dt: number): void {
  const playing = w.phase === 'play';
  if (playing) tickTimers(w, dt);
  // Capsules stay catchable while a new ball waits on the paddle.
  if (!playing && w.phase !== 'serve') return;

  const p = w.paddle;
  const fluid = w.fluid;
  const ease = 1 - Math.exp(-CAPSULES.ease * dt);
  const items = w.capsules.items;
  const n = w.capsules.count;
  for (let i = 0; i < n; i++) {
    const c = items[i] as Capsule;
    if (!c.active) continue;
    c.prevX = c.x;
    c.prevY = c.y;
    c.t += dt;

    const tx = fluid.sampleU(c.x, c.y) * CAPSULES.fluidDrift;
    const ty = fluid.sampleV(c.x, c.y) * CAPSULES.fluidDrift + CAPSULES.fallSpeed;
    c.vx += (tx - c.vx) * ease;
    c.vy += (ty - c.vy) * ease;
    c.x += c.vx * dt;
    c.y += c.vy * dt;

    if (c.x < HW) {
      c.x = HW;
      if (c.vx < 0) c.vx = -c.vx * CAPSULES.wallBounce;
    } else if (c.x > WORLD_W - HW) {
      c.x = WORLD_W - HW;
      if (c.vx > 0) c.vx = -c.vx * CAPSULES.wallBounce;
    }
    if (c.y < HH) {
      c.y = HH;
      if (c.vy < 0) c.vy = 0;
    }

    if (Math.abs(c.x - p.x) <= HW + p.w / 2 && Math.abs(c.y - p.y) <= HH + p.h / 2) {
      collect(w, c);
    } else if (c.y - HH > WORLD_H) {
      w.capsules.release(c);
    }
  }
}

function draw(w: World, r: Renderer, alpha: number): void {
  const items = w.capsules.items;
  for (let i = 0; i < w.capsules.count; i++) {
    const c = items[i] as Capsule;
    if (!c.active) continue;
    const x = c.prevX + (c.x - c.prevX) * alpha;
    const y = c.prevY + (c.y - c.prevY) * alpha;
    const id = SPRITE_ID.get(c.kind) as string;
    if (hasSprite(id)) {
      r.sprite(id, x, y, { frame: Math.floor(c.t / CAPSULES.frameTime) % CAPSULES.frames });
    } else {
      const d = DEF_BY_KIND.get(c.kind) as CapsuleDef;
      r.rect(x - HW, y - HH, CAPSULES.w, CAPSULES.h, d.color);
      r.text(d.letter, x, y - 3, { align: 'center', font: 'small' });
    }
  }
}

export const capsulesModule: GameModule = {
  name: 'capsules',
  init(w) {
    w.events.on('brickDestroyed', (e) => onBrickDestroyed(w, e));
    w.events.on('levelStarted', () => clearEffects(w));
    w.events.on('lifeLost', () => clearEffects(w));
  },
  systems: [{ name: 'capsules', update }],
  layers: [{ name: 'capsules', z: 40, draw }],
};
