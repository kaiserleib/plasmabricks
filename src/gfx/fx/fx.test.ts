import { afterEach, describe, expect, it } from 'vitest';
import { BRICKS } from '../../content/bricks';
import { createRng } from '../../engine/rng';
import { createGame, createHeadlessGame, type Game } from '../../game/game';
import { MODULES, SIM_MODULES } from '../../game/modules';
import { platform, setPlatform, type HapticKind } from '../../platform';
import { damageBrick } from '../../sim/bricks';
import { BRICK_COLS, BRICK_ROWS, WORLD_H, type Ball } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { NEON, WHITE } from '../palette';
import type { Renderer } from '../renderer';
import {
  BOSS_BURST_PARTICLES,
  BOSS_BURST_TIME,
  CONFETTI_COUNT,
  Fx,
  SHARDS_PER_BRICK,
  fxFor,
  fxModule,
  hapticsAreEnabled,
  setHapticsEnabled,
  setHitstopSink,
} from './index';
import { HITSTOP_MAX, HitstopGate, requestHitstop } from './hitstop';
import { PARTICLE_CAPACITY, PK, ParticlePool, RAMP, SPARK_SOFT_CAP } from './particles';
import { POPUP_CAPACITY, ScorePopups, popupColor } from './popups';
import { SHAKE_MAX, Shake } from './shake';
import { TOAST_QUEUE_MAX, TOAST_TIME, TOAST_Y, Toasts } from './toasts';

const DT = 1 / 60;

function setup(log: string[] = []): { w: World; fx: Fx } {
  const w = createWorld({ seed: 'fx-test' });
  const fx = new Fx({
    haptic: (k) => log.push(`haptic ${k}`),
    hitstop: (d) => log.push(`hitstop ${d}`),
  });
  fx.attach(w);
  return { w, fx };
}

function ballAt(x: number, y: number): Ball {
  return {
    active: true,
    id: 1,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    r: 3,
    stuck: false,
    stuckDx: 0,
    age: 0,
  };
}

function countKind(p: ParticlePool, kind: number): number {
  let n = 0;
  for (let i = 0; i < p.count; i++) if (p.kind[i] === kind) n++;
  return n;
}

const STEEL = BRICKS.findIndex((b) => b?.id === 'steel');
const PINK = BRICKS.findIndex((b) => b?.id === 'pink');

describe('ParticlePool', () => {
  it('holds at least 256 and drops spawns past capacity without throwing', () => {
    const p = new ParticlePool();
    expect(PARTICLE_CAPACITY).toBeGreaterThanOrEqual(256);
    for (let i = 0; i < PARTICLE_CAPACITY + 50; i++) p.spawn(PK.shard, 0, 0, 0, 0, 1, RAMP.pink);
    expect(p.count).toBe(PARTICLE_CAPACITY);
    expect(p.dropped).toBe(50);
  });

  it('never allocates after construction', () => {
    const p = new ParticlePool();
    const arrays = [p.x, p.y, p.vx, p.vy, p.g, p.drag, p.life, p.ttl, p.size, p.grow];
    const buffers = arrays.map((a) => a.buffer);
    const rng = createRng('pool');
    let peak = 0;
    for (let tick = 0; tick < 600; tick++) {
      for (let i = 0; i < 20; i++) {
        p.spawn(rng.int(0, 3) as 0, 0, 0, rng.range(-50, 50), 0, rng.range(0.05, 1), RAMP.cyan);
      }
      p.update(DT);
      peak = Math.max(peak, p.count);
      expect(p.count).toBeLessThanOrEqual(p.capacity);
    }
    expect(peak).toBeGreaterThan(SPARK_SOFT_CAP);
    expect([p.x, p.y, p.vx, p.vy, p.g, p.drag, p.life, p.ttl, p.size, p.grow]).toEqual(arrays);
    arrays.forEach((a, i) => {
      expect(a.buffer).toBe(buffers[i]);
      expect(a.length).toBe(PARTICLE_CAPACITY);
    });
    expect(p.kind.length).toBe(PARTICLE_CAPACITY);
    expect(p.ramp.length).toBe(PARTICLE_CAPACITY);
  });

  it('throttles sparks near the cap, but not other kinds', () => {
    const p = new ParticlePool();
    for (let i = 0; i <= SPARK_SOFT_CAP; i++) p.spawn(PK.shard, 0, 0, 0, 0, 1, RAMP.pink);
    expect(p.spawn(PK.spark, 0, 0, 0, 0, 1, RAMP.white)).toBe(-1);
    expect(p.spawn(PK.shard, 0, 0, 0, 0, 1, RAMP.pink)).toBeGreaterThanOrEqual(0);
  });

  it('moves, applies gravity and drag, and expires particles', () => {
    const p = new ParticlePool();
    p.spawn(PK.shard, 0, 0, 60, 0, 0.5, RAMP.pink);
    p.spawn(PK.shard, 0, 0, 60, 0, 0.5, RAMP.pink, 1, 100, 0.1);
    p.update(0.25);
    expect(p.x[0]).toBeCloseTo(15);
    expect(p.x[1] as number).toBeLessThan(15);
    expect(p.y[0]).toBe(0);
    expect(p.y[1] as number).toBeGreaterThan(0);
    p.update(0.3);
    expect(p.count).toBe(0);
  });
});

describe('Shake', () => {
  it('offsets in whole pixels, capped at 3 px, decaying to exactly 0', () => {
    const s = new Shake();
    const rng = createRng('shake');
    s.add(20, 0.5);
    let maxSeen = 0;
    for (let i = 0; i < 20; i++) {
      s.update(DT, rng);
      expect(Number.isInteger(s.x) && Number.isInteger(s.y)).toBe(true);
      maxSeen = Math.max(maxSeen, Math.abs(s.x), Math.abs(s.y));
    }
    expect(SHAKE_MAX).toBe(3);
    expect(maxSeen).toBeLessThanOrEqual(SHAKE_MAX);
    expect(maxSeen).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) s.update(DT, rng);
    expect(Object.is(s.x, 0) && Object.is(s.y, 0)).toBe(true);
    expect(s.current()).toBe(0);
    expect(s.active).toBe(false);
  });

  it('keeps the stronger shake and ignores bad input', () => {
    const s = new Shake();
    s.add(3, 0.25);
    s.add(1, 5);
    expect(s.current()).toBe(3);
    s.add(NaN, 1);
    s.add(2, 0);
    expect(s.current()).toBe(3);
  });

  it('stops drawing from its rng once it is over', () => {
    const s = new Shake();
    const rng = createRng('idle');
    s.add(3, 0.1);
    for (let i = 0; i < 10; i++) s.update(DT, rng);
    const probe = createRng('idle');
    let used = 0;
    const after = rng.next();
    while (probe.next() !== after) used++;
    for (let i = 0; i < 10; i++) s.update(DT, rng);
    expect(rng.next()).toBe(probe.next());
    expect(used).toBeGreaterThan(0);
  });
});

describe('HitstopGate', () => {
  it('caps a request and ignores requests while one is running', () => {
    let now = 0;
    const g = new HitstopGate(() => now);
    expect(g.request(1)).toBe(HITSTOP_MAX);
    now = 50;
    expect(g.request(0.05)).toBe(0);
    now = 121;
    expect(g.request(0.05)).toBe(0.05);
    expect(g.request(0)).toBe(0);
  });

  it('forwards to the sink, and is a no-op without one', () => {
    setHitstopSink(null);
    expect(requestHitstop(0.05)).toBe(false);
    const got: number[] = [];
    setHitstopSink((s) => got.push(s));
    expect(requestHitstop(0.05)).toBe(true);
    expect(got).toEqual([0.05]);
    setHitstopSink(null);
  });
});

describe('Toasts', () => {
  it('shows one line at a time for 1.2 s, in the top third', () => {
    const t = new Toasts();
    t.push('WIDE');
    t.push('FIRE');
    expect(t.text).toBe('WIDE');
    expect(t.queued).toBe(1);
    for (let i = 0; i < Math.ceil(TOAST_TIME / DT) - 2; i++) t.update(DT);
    expect(t.text).toBe('WIDE');
    for (let i = 0; i < 4; i++) t.update(DT);
    expect(t.text).toBe('FIRE');
    for (let i = 0; i < Math.ceil(TOAST_TIME / DT) + 2; i++) t.update(DT);
    expect(t.visible).toBe(false);
    expect(TOAST_Y).toBeLessThan(WORLD_H / 3);
  });

  it('drops the oldest waiting line under a flood', () => {
    const t = new Toasts();
    for (let i = 0; i < TOAST_QUEUE_MAX + 5; i++) t.push(`T${i}`);
    expect(t.text).toBe('T0');
    expect(t.queued).toBe(TOAST_QUEUE_MAX);
    for (let i = 0; i < Math.ceil(TOAST_TIME / DT) + 1; i++) t.update(DT);
    expect(t.text).toBe('T5');
    t.push('');
    expect(t.queued).toBe(TOAST_QUEUE_MAX - 1);
  });
});

describe('ScorePopups', () => {
  it('steps pink, yellow, white with combo', () => {
    expect(popupColor(1)).toBe(NEON.pink);
    expect(popupColor(4)).toBe(NEON.yellow);
    expect(popupColor(8)).toBe(WHITE);
    expect(popupColor(16)).toBe(WHITE);
  });

  it('recycles the oldest when full', () => {
    const p = new ScorePopups();
    for (let i = 0; i < POPUP_CAPACITY; i++) {
      p.spawn(0, 0, i, 1);
      p.update(DT);
    }
    p.spawn(0, 0, 999, 1);
    expect(p.count).toBe(POPUP_CAPACITY);
    expect(p.items.some((x) => x.text === '+0')).toBe(false);
    expect(p.items.some((x) => x.text === '+999')).toBe(true);
    for (let i = 0; i < 60; i++) p.update(DT);
    expect(p.count).toBe(0);
  });
});

describe('Fx reactions', () => {
  it('brickDestroyed: 5 shards in the brick color and a 2-tick flash', () => {
    const { w, fx } = setup();
    w.events.emit('brickDestroyed', {
      col: 2,
      row: 3,
      type: PINK,
      x: 50,
      y: 70,
      cause: 'ball',
      ball: null,
    });
    expect(SHARDS_PER_BRICK).toBe(5);
    expect(fx.particles.count).toBe(5);
    expect(countKind(fx.particles, PK.shard)).toBe(5);
    for (let i = 0; i < 5; i++) {
      expect(fx.particles.ramp[i]).toBe(RAMP.pink);
      expect(fx.particles.g[i] as number).toBeGreaterThan(0);
      expect(fx.particles.ttl[i] as number).toBeLessThanOrEqual(0.5);
    }
    expect(fx.flashCount).toBe(1);
    fx.update(DT);
    expect(fx.flashCount).toBe(1);
    fx.update(DT);
    expect(fx.flashCount).toBe(1);
    fx.update(DT);
    expect(fx.flashCount).toBe(0);
  });

  it('brickHit: 2 sparks, grey on steel', () => {
    const { w, fx } = setup();
    w.events.emit('brickHit', { col: 0, row: 0, type: PINK, hpLeft: 1, x: 10, y: 34 });
    expect(fx.particles.count).toBe(2);
    expect(countKind(fx.particles, PK.spark)).toBe(2);
    expect(fx.particles.ramp[0]).toBe(RAMP.pink);
    w.events.emit('brickHit', { col: 0, row: 0, type: STEEL, hpLeft: -1, x: 10, y: 34 });
    expect(fx.particles.count).toBe(4);
    expect([fx.particles.ramp[2], fx.particles.ramp[3]]).toEqual([RAMP.steel, RAMP.steel]);
  });

  it('ball contacts: 3 sparks on paddle and collider, a ring on walls', () => {
    const { w, fx } = setup();
    const ball = ballAt(100, 360);
    w.events.emit('ballPaddle', { ball });
    expect(countKind(fx.particles, PK.spark)).toBe(3);
    w.events.emit('ballCollider', { ball, x: 104, y: 360 });
    expect(countKind(fx.particles, PK.spark)).toBe(6);
    w.events.emit('ballWall', { ball, x: 0, y: 200 });
    expect(countKind(fx.particles, PK.ring)).toBe(1);
    expect(fx.particles.count).toBe(7);
  });

  it('scoreChanged: a +N popup colored by combo; none for zero', () => {
    const { w, fx } = setup();
    w.events.emit('scoreChanged', { score: 40, delta: 40, x: 60, y: 80, combo: 4 });
    w.events.emit('scoreChanged', { score: 40, delta: 0, x: 60, y: 80, combo: 4 });
    expect(fx.popups.count).toBe(1);
    const p = fx.popups.items[0]!;
    expect([p.text, p.color, p.x, p.y]).toEqual(['+40', NEON.yellow, 60, 80]);
  });

  it('comboChanged: a flourish only at ×4, ×8 and ×16', () => {
    const { w, fx } = setup();
    const seen: string[] = [];
    for (let combo = 1; combo <= 16; combo++) {
      fx.comboText = '';
      w.events.emit('comboChanged', { combo });
      if (fx.comboText) seen.push(fx.comboText);
    }
    expect(seen).toEqual(['×4', '×8', '×16']);
    for (let i = 0; i < 40; i++) fx.update(DT);
    expect(fx.comboText).toBe('');
  });

  it('capsuleCollected: ring burst in the capsule color and a toast with its name', () => {
    const log: string[] = [];
    const { w, fx } = setup(log);
    w.events.emit('capsuleCollected', { kind: 'wide', x: 120, y: 370 });
    expect(countKind(fx.particles, PK.ring)).toBe(2);
    expect(fx.particles.ramp[0]).toBe(RAMP.blue);
    expect(fx.toasts.text).toBe('WIDE');
    w.events.emit('capsuleCollected', { kind: 'multiball', x: 120, y: 370 });
    expect(fx.toasts.queued).toBe(1);
    expect(log).toEqual(['haptic light', 'haptic light']);
  });

  it('ballLost streaks down; lifeLost shakes 3 px for 0.25 s with a heavy haptic', () => {
    const log: string[] = [];
    const { w, fx } = setup(log);
    w.events.emit('ballLost', { x: 77, left: 0 });
    expect(countKind(fx.particles, PK.streak)).toBe(5);
    for (let i = 0; i < 5; i++) {
      expect(Math.abs((fx.particles.x[i] as number) - 77)).toBeLessThanOrEqual(3);
      expect(fx.particles.vy[i] as number).toBeGreaterThan(0);
    }
    w.events.emit('lifeLost', { livesLeft: 2 });
    expect(fx.shake.current()).toBe(3);
    expect(log).toEqual(['haptic heavy']);
    for (let i = 0; i < 14; i++) fx.update(DT);
    expect(fx.shake.active).toBe(true);
    for (let i = 0; i < 2; i++) fx.update(DT);
    expect(fx.shake.active).toBe(false);
    expect([fx.shake.x, fx.shake.y]).toEqual([0, 0]);
  });

  it('barrierSaved flashes the floor', () => {
    const { w, fx } = setup();
    w.events.emit('barrierSaved', { x: 40 });
    expect(fx.floorFlash).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) fx.update(DT);
    expect(fx.floorFlash).toBe(0);
  });

  it('bossHit sparks; bossDefeated stages 40+ particles over 0.6 s with shake and hitstop', () => {
    const log: string[] = [];
    const { w, fx } = setup(log);
    w.events.emit('bossHit', { id: 'core', hpLeft: 3, x: 120, y: 90 });
    expect(countKind(fx.particles, PK.spark)).toBe(4);
    fx.clear();
    const before = fx.particles.spawned;
    w.events.emit('bossDefeated', { id: 'core', x: 120, y: 90 });
    expect(log).toEqual(['hitstop 0.1', 'haptic heavy']);
    expect(fx.shake.current()).toBe(3);
    const immediately = fx.particles.spawned - before;
    expect(immediately).toBeLessThan(10);
    for (let i = 0; i < 18; i++) fx.update(DT);
    const halfway = fx.particles.spawned - before;
    expect(halfway).toBeGreaterThan(immediately);
    expect(halfway).toBeLessThan(BOSS_BURST_PARTICLES);
    for (let i = 0; i < Math.ceil(BOSS_BURST_TIME / DT); i++) fx.update(DT);
    const total = fx.particles.spawned - before;
    expect(total).toBeGreaterThanOrEqual(40);
    expect(fx.particles.dropped).toBe(0);
    // The burst ends: nothing more is emitted afterwards.
    for (let i = 0; i < 30; i++) fx.update(DT);
    expect(fx.particles.spawned - before).toBe(total);
  });

  it('levelCleared rains confetti from the top', () => {
    const { w, fx } = setup();
    w.events.emit('levelCleared', { levelIndex: 0, score: 100, stars: 3 });
    expect(fx.particles.count).toBe(CONFETTI_COUNT);
    for (let i = 0; i < fx.particles.count; i++) {
      expect(fx.particles.y[i] as number).toBeLessThan(0);
      expect(fx.particles.vy[i] as number).toBeGreaterThan(0);
    }
  });

  it('shake, hitstop, haptic and toast events are applied', () => {
    const log: string[] = [];
    const { w, fx } = setup(log);
    w.events.emit('shake', { mag: 50, dur: 0.3 });
    w.events.emit('hitstop', { dur: 0.05 });
    w.events.emit('haptic', { kind: 'medium' });
    w.events.emit('toast', { text: 'CORE ONLINE' });
    expect(log).toEqual(['hitstop 0.05', 'haptic medium']);
    expect(fx.toasts.text).toBe('CORE ONLINE');
    let maxSeen = 0;
    for (let i = 0; i < 10; i++) {
      fx.update(DT);
      maxSeen = Math.max(maxSeen, Math.abs(fx.shake.x), Math.abs(fx.shake.y));
    }
    expect(maxSeen).toBeGreaterThan(0);
    expect(maxSeen).toBeLessThanOrEqual(3);
  });

  it('a flood of events never overflows the pool', () => {
    const { w, fx } = setup();
    const ball = ballAt(100, 200);
    for (let tick = 0; tick < 120; tick++) {
      for (let i = 0; i < 12; i++) {
        w.events.emit('brickDestroyed', {
          col: i,
          row: 0,
          type: 1 + (i % 6),
          x: 10 + i * 20,
          y: 34,
          cause: 'bomb',
          ball: null,
        });
        w.events.emit('brickHit', { col: i, row: 1, type: STEEL, hpLeft: -1, x: 10, y: 46 });
        w.events.emit('scoreChanged', { score: 0, delta: 10, x: 10, y: 34, combo: i });
      }
      w.events.emit('ballWall', { ball, x: 0, y: 100 });
      w.events.emit('levelCleared', { levelIndex: 0, score: 0, stars: 1 });
      w.events.emit('bossDefeated', { id: 'core', x: 120, y: 90 });
      fx.update(DT);
      expect(fx.particles.count).toBeLessThanOrEqual(PARTICLE_CAPACITY);
      expect(fx.popups.count).toBeLessThanOrEqual(POPUP_CAPACITY);
    }
    expect(fx.particles.dropped).toBeGreaterThan(0);
  });

  it('detach stops reacting', () => {
    const { w, fx } = setup();
    fx.detach();
    w.events.emit('levelCleared', { levelIndex: 0, score: 0, stars: 1 });
    expect(fx.particles.count).toBe(0);
  });
});

describe('haptics flag', () => {
  const original = platform;
  afterEach(() => {
    setPlatform(original);
    setHapticsEnabled(true);
  });

  it('is on by default and gates platform.haptics.impact', () => {
    const got: HapticKind[] = [];
    setPlatform({ ...original, haptics: { impact: (k) => got.push(k) } });
    const w = createWorld();
    new Fx().attach(w);
    expect(hapticsAreEnabled()).toBe(true);
    w.events.emit('haptic', { kind: 'light' });
    setHapticsEnabled(false);
    w.events.emit('haptic', { kind: 'heavy' });
    w.events.emit('lifeLost', { livesLeft: 1 });
    setHapticsEnabled(true);
    w.events.emit('lifeLost', { livesLeft: 0 });
    expect(got).toEqual(['light', 'heavy']);
  });
});

describe('drawing', () => {
  it('draws every effect through the Renderer primitives without touching ctx', () => {
    const calls = { rect: 0, text: 0, circle: 0 };
    const r = {
      get ctx(): never {
        throw new Error('fx must not use ctx directly');
      },
      width: 240,
      height: 400,
      offsetY: 0,
      shakeX: 0,
      shakeY: 0,
      sprite: () => {},
      rect: () => void calls.rect++,
      text: () => void calls.text++,
      circle: () => void calls.circle++,
    } as unknown as Renderer;
    const game = createGame({ modules: [fxModule] });
    const w = game.world;
    const ball = ballAt(100, 300);
    w.run.effects.barrier = 1;
    w.events.emit('brickDestroyed', {
      col: 0,
      row: 0,
      type: PINK,
      x: 10,
      y: 34,
      cause: 'ball',
      ball,
    });
    w.events.emit('brickHit', { col: 0, row: 0, type: STEEL, hpLeft: -1, x: 10, y: 34 });
    w.events.emit('ballWall', { ball, x: 0, y: 100 });
    w.events.emit('ballLost', { x: 50, left: 1 });
    w.events.emit('barrierSaved', { x: 50 });
    w.events.emit('scoreChanged', { score: 10, delta: 10, x: 10, y: 34, combo: 8 });
    w.events.emit('comboChanged', { combo: 8 });
    w.events.emit('capsuleCollected', { kind: 'fire', x: 100, y: 370 });
    w.events.emit('shake', { mag: 3, dur: 1 });
    for (let i = 0; i < 12; i++) {
      game.step(DT);
      game.render(r, 0.5);
      // The overlay layer always hands the renderer back unshaken for the HUD.
      expect([r.shakeX, r.shakeY]).toEqual([0, 0]);
    }
    expect(calls.rect).toBeGreaterThan(0);
    expect(calls.text).toBeGreaterThan(0);
    expect(calls.circle).toBeGreaterThan(0);
  });
});

// --- fx never changes the sim ---

function snapshot(g: Game): string {
  const w = g.world;
  const balls: number[] = [];
  w.balls.each((b) => balls.push(b.id, b.x, b.y, b.vx, b.vy, b.stuck ? 1 : 0));
  const caps: number[] = [];
  w.capsules.each((c) => caps.push(c.id, c.x, c.y));
  let dye = 0;
  let vel = 0;
  const f = w.fluid;
  for (let i = 0; i < f.r.length; i++) {
    dye += (f.r[i] as number) + (f.g[i] as number) + (f.b[i] as number);
    vel += (f.u[i] as number) + (f.v[i] as number);
  }
  return JSON.stringify({
    tick: w.tick,
    time: w.time,
    phase: w.phase,
    run: w.run,
    paddle: w.paddle,
    balls,
    caps,
    bricks: Array.from(w.bricks.type),
    hp: Array.from(w.bricks.hp),
    remaining: w.bricks.remaining,
    colliders: w.colliders.length,
    dye,
    vel,
    nextId: w.nextId(),
    // Any extra draw on world.rng would shift this.
    rng: [w.rng.next(), w.rng.next()],
  });
}

/** Stands in for the gameplay modules that are still placeholders: the same events on any world. */
function script(g: Game, tick: number): void {
  const w = g.world;
  const ev = w.events;
  if (tick % 7 === 0) {
    const col = (tick / 7) % BRICK_COLS;
    const row = ((tick / 7) | 0) % BRICK_ROWS;
    damageBrick(w, col, row, 1, 'script');
    ev.emit('scoreChanged', { score: tick, delta: 10, x: col * 20, y: 40, combo: 1 + (tick % 16) });
    ev.emit('comboChanged', { combo: 1 + (tick % 16) });
  }
  const ball = w.balls.items[0];
  if (tick % 11 === 0 && ball) {
    ev.emit('ballPaddle', { ball });
    ev.emit('ballWall', { ball, x: 0, y: 100 });
    ev.emit('ballCollider', { ball, x: 100, y: 100 });
  }
  if (tick % 60 === 30) ev.emit('capsuleCollected', { kind: 'overcharge', x: 120, y: 370 });
  if (tick % 90 === 45) {
    ev.emit('ballLost', { x: 80, left: 1 });
    ev.emit('barrierSaved', { x: 80 });
    ev.emit('lifeLost', { livesLeft: 2 });
  }
  if (tick % 100 === 50) ev.emit('bossHit', { id: 'core', hpLeft: 1, x: 120, y: 90 });
  if (tick === 200) ev.emit('bossDefeated', { id: 'core', x: 120, y: 90 });
  if (tick === 300) ev.emit('levelCleared', { levelIndex: 0, score: 1, stars: 1 });
  if (tick % 120 === 10) {
    ev.emit('shake', { mag: 2, dur: 0.2 });
    ev.emit('hitstop', { dur: 0.05 });
    ev.emit('haptic', { kind: 'light' });
    ev.emit('toast', { text: 'HELLO' });
  }
}

function run(g: Game, ticks: number): void {
  for (let t = 1; t <= ticks; t++) {
    script(g, t);
    g.step(DT);
  }
}

describe('fx never changes the sim', () => {
  it('is in MODULES but not SIM_MODULES', () => {
    expect(MODULES).toContain(fxModule);
    expect(SIM_MODULES).not.toContain(fxModule);
  });

  it('600 ticks with fx attached match a headless run exactly', () => {
    const withFx = createGame({ seed: 'determinism', modules: [...SIM_MODULES, fxModule] });
    const headless = createHeadlessGame({ seed: 'determinism' });
    const fx = fxFor(withFx.world);
    expect(fx).toBeDefined();
    expect(fxFor(headless.world)).toBeUndefined();
    run(withFx, 600);
    run(headless, 600);
    // The fx really ran: otherwise this test proves nothing.
    expect(fx!.particles.spawned).toBeGreaterThan(200);
    expect(snapshot(withFx)).toBe(snapshot(headless));
  });

  it('the full module list matches a headless run too', () => {
    const full = createGame({ seed: 'determinism-2' });
    const headless = createHeadlessGame({ seed: 'determinism-2' });
    run(full, 600);
    run(headless, 600);
    expect(fxFor(full.world)!.particles.spawned).toBeGreaterThan(200);
    expect(snapshot(full)).toBe(snapshot(headless));
  });
});
