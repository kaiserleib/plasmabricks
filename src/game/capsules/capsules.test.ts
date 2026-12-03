import { describe, expect, it } from 'vitest';
import { brickTypeOf } from '../../content/bricks';
import { CAPSULE_DEFS, CAPSULES } from '../../content/capsules';
import { TUNING } from '../../content/tuning';
import { damageBrick, setBrick } from '../../sim/bricks';
import { spawnBall, spawnCapsule, spawnStuckBall } from '../../sim/spawn';
import { PADDLE_Y, WORLD_H, WORLD_W, type CapsuleKind, type Fluid } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { applyCapsule, capsulesModule, pickCapsuleKind } from './index';

const DT = 1 / 60;
const system = capsulesModule.systems![0]!;

function setup(seed = 'caps'): World {
  const w = createWorld({ seed });
  capsulesModule.init!(w);
  w.phase = 'play';
  return w;
}

function step(w: World, seconds = DT): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    system.update(w, DT);
    w.capsules.compact();
    w.balls.compact();
  }
}

function breakBrick(w: World, ch: string, col = 3, row = 2): void {
  setBrick(w, col, row, brickTypeOf(ch));
  damageBrick(w, col, row, 9, 'ball');
}

function stubFlow(w: World, u: number, v: number): void {
  const f = w.fluid as { -readonly [K in keyof Fluid]: Fluid[K] };
  f.sampleU = () => u;
  f.sampleV = () => v;
}

function record<K extends 'effectStarted' | 'effectEnded' | 'capsuleCollected'>(
  w: World,
  type: K,
): CapsuleKind[] {
  const out: CapsuleKind[] = [];
  w.events.on(type, (e) => out.push(e.kind));
  return out;
}

function sfxLog(w: World): string[] {
  const out: string[] = [];
  w.events.on('sfx', (e) => out.push(e.id));
  return out;
}

/** Drops a capsule onto the paddle and runs one tick. */
function catchCapsule(w: World, kind: CapsuleKind): void {
  spawnCapsule(w, kind, w.paddle.x, PADDLE_Y - 4);
  step(w);
}

describe('capsule drops', () => {
  it('a cache always drops', () => {
    const w = setup();
    w.level = { ...({} as NonNullable<World['level']>), capsuleRate: 0 };
    for (let i = 0; i < 10; i++) {
      w.capsules.clear();
      breakBrick(w, 'K');
      expect(w.capsules.count).toBe(1);
    }
  });

  it('caches ignore the falling cap', () => {
    const w = setup();
    for (let i = 0; i < 7; i++) breakBrick(w, 'K');
    expect(w.capsules.count).toBe(7);
  });

  it('caches never overflow the pool', () => {
    const w = setup();
    for (let i = 0; i < TUNING.maxCapsules + 5; i++) breakBrick(w, 'K');
    expect(w.capsules.count).toBe(TUNING.maxCapsules);
    expect(w.capsules.droppedSpawns).toBe(0);
  });

  it('drop rate roughly matches the default and the level override', () => {
    for (const rate of [undefined, 0.5]) {
      const w = setup('rate');
      if (rate !== undefined) {
        w.level = { ...({} as NonNullable<World['level']>), capsuleRate: rate };
      }
      const trials = 4000;
      let drops = 0;
      for (let i = 0; i < trials; i++) {
        breakBrick(w, 'a');
        drops += w.capsules.count;
        w.capsules.clear();
      }
      const expected = rate ?? 0.12;
      expect(Math.abs(drops / trials - expected)).toBeLessThan(0.025);
    }
  });

  it('at most 4 random capsules fall at once', () => {
    const w = setup();
    w.level = { ...({} as NonNullable<World['level']>), capsuleRate: 1 };
    for (let i = 0; i < 20; i++) breakBrick(w, 'a');
    expect(w.capsules.count).toBe(CAPSULES.maxFalling);
  });

  it('nothing drops outside play', () => {
    const w = setup();
    for (const phase of ['serve', 'clear', 'over'] as const) {
      w.phase = phase;
      breakBrick(w, 'K');
      expect(w.capsules.count).toBe(0);
    }
  });

  it('spawns at the brick and plays the drop sound', () => {
    const w = setup();
    const sfx = sfxLog(w);
    breakBrick(w, 'K', 5, 4);
    const c = w.capsules.items[0]!;
    expect(c.x).toBe(110);
    expect(c.y).toBe(28 + 4 * 12 + 6);
    expect(sfx).toContain('capsule_drop');
  });

  it('kind odds follow the weights; life is rare', () => {
    const w = setup('odds');
    const counts = new Map<CapsuleKind, number>();
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const k = pickCapsuleKind(w);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    for (const d of CAPSULE_DEFS) {
      expect(Math.abs((counts.get(d.kind) ?? 0) / n - d.weight / 100)).toBeLessThan(0.012);
    }
    expect((counts.get('life') ?? 0) / n).toBeLessThan(0.05);
  });

  it('never picks barrier while one is held, or life at max lives', () => {
    const w = setup();
    w.run.effects.barrier = 1;
    w.run.lives = TUNING.maxLives;
    for (let i = 0; i < 3000; i++) {
      const k = pickCapsuleKind(w);
      expect(k).not.toBe('barrier');
      expect(k).not.toBe('life');
    }
  });
});

describe('capsule motion', () => {
  it('falls at 55 px/s in still plasma', () => {
    const w = setup();
    const c = spawnCapsule(w, 'wide', 120, 50)!;
    step(w, 2);
    expect(c.vx).toBe(0);
    expect(c.vy).toBeCloseTo(55, 1);
    expect(c.y).toBeGreaterThan(130);
    expect(c.prevY).toBeLessThan(c.y);
  });

  it('a jet blows a capsule back up and sideways flow carries it', () => {
    const w = setup();
    stubFlow(w, 80, -200);
    const c = spawnCapsule(w, 'wide', 120, 200)!;
    step(w, 2);
    expect(c.y).toBeLessThan(200);
    expect(c.x).toBeGreaterThan(120);
    expect(c.vy).toBeCloseTo(55 - 200 * 0.6, 0);
  });

  it('intake pulls it down faster', () => {
    const w = setup();
    stubFlow(w, 0, 100);
    const c = spawnCapsule(w, 'wide', 30, 100)!;
    step(w, 1);
    expect(c.vy).toBeGreaterThan(100);
  });

  it('stays inside the side walls and under the top', () => {
    const w = setup();
    stubFlow(w, -400, -400);
    const c = spawnCapsule(w, 'wide', 30, 40)!;
    for (let i = 0; i < 240; i++) {
      step(w);
      expect(c.x).toBeGreaterThanOrEqual(CAPSULES.w / 2);
      expect(c.y).toBeGreaterThanOrEqual(CAPSULES.h / 2);
    }
    stubFlow(w, 400, 0);
    for (let i = 0; i < 240 && c.active; i++) {
      step(w);
      expect(c.x).toBeLessThanOrEqual(WORLD_W - CAPSULES.w / 2);
    }
  });

  it('bounces softly off a side wall', () => {
    const w = setup();
    const c = spawnCapsule(w, 'wide', CAPSULES.w / 2 + 0.5, 100)!;
    c.vx = -100;
    step(w);
    expect(c.vx).toBeGreaterThan(0);
    expect(c.vx).toBeLessThan(60);
  });

  it('is released below the floor without being collected', () => {
    const w = setup();
    const got = record(w, 'capsuleCollected');
    w.paddle.x = 200;
    spawnCapsule(w, 'wide', 30, WORLD_H - 20);
    step(w, 1.5);
    expect(w.capsules.count).toBe(0);
    expect(got).toEqual([]);
    expect(w.run.effects.wide).toBe(0);
  });
});

describe('catching', () => {
  it('releases, emits, plays sound and haptic', () => {
    const w = setup();
    const got = record(w, 'capsuleCollected');
    const sfx = sfxLog(w);
    const haptics: string[] = [];
    w.events.on('haptic', (e) => haptics.push(e.kind));
    catchCapsule(w, 'wide');
    expect(w.capsules.count).toBe(0);
    expect(got).toEqual(['wide']);
    expect(sfx).toEqual(['capsule_get']);
    expect(haptics).toEqual(['light']);
  });

  it('a falling capsule is caught by a paddle underneath it, missed otherwise', () => {
    const w = setup();
    w.paddle.x = 60;
    spawnCapsule(w, 'slow', 60 + w.paddle.w / 2 + 5, 300);
    spawnCapsule(w, 'fire', 60 + w.paddle.w / 2 + 20, 300);
    step(w, 3);
    expect(w.run.effects.slow).toBeGreaterThan(0);
    expect(w.run.effects.fire).toBe(0);
    expect(w.capsules.count).toBe(0);
  });

  it.each([
    ['wide', 20],
    ['overcharge', 10],
    ['slow', 10],
    ['fire', 8],
    ['catch', 15],
  ] as const)('%s runs for %d s and refreshes on re-catch', (kind, secs) => {
    const w = setup();
    const started = record(w, 'effectStarted');
    catchCapsule(w, kind);
    expect(w.run.effects[kind]).toBe(secs);
    expect(started).toEqual([kind]);
    step(w, 3);
    expect(w.run.effects[kind]).toBeCloseTo(secs - 3, 5);
    catchCapsule(w, kind);
    expect(w.run.effects[kind]).toBe(secs);
    expect(started).toEqual([kind, kind]);
  });

  it('overcharge refills energy', () => {
    const w = setup();
    w.paddle.energy = 0.1;
    catchCapsule(w, 'overcharge');
    expect(w.paddle.energy).toBe(1);
  });

  it('barrier grants one save', () => {
    const w = setup();
    catchCapsule(w, 'barrier');
    expect(w.run.effects.barrier).toBe(1);
    applyCapsule(w, 'barrier');
    expect(w.run.effects.barrier).toBe(1);
  });

  it('life adds one up to the max', () => {
    const w = setup();
    const sfx = sfxLog(w);
    catchCapsule(w, 'life');
    expect(w.run.lives).toBe(TUNING.startLives + 1);
    expect(sfx).toContain('extra_life');
    for (let i = 0; i < 5; i++) applyCapsule(w, 'life');
    expect(w.run.lives).toBe(TUNING.maxLives);
  });

  it('multiball triples flying balls at ±20° and skips stuck ones', () => {
    const w = setup();
    spawnBall(w, 100, 200, 0, -150);
    spawnStuckBall(w);
    catchCapsule(w, 'multiball');
    expect(w.balls.count).toBe(4);
    const clones = w.balls.items.slice(2, 4);
    const angles = clones.map((b) => (Math.atan2(b.vx, -b.vy) * 180) / Math.PI).sort();
    expect(angles[0]).toBeCloseTo(-20, 4);
    expect(angles[1]).toBeCloseTo(20, 4);
    for (const b of clones) {
      expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(150, 4);
      expect(b.x).toBe(100);
      expect(b.y).toBe(200);
      expect(b.stuck).toBe(false);
    }
  });

  it('multiball respects the ball cap', () => {
    const w = setup();
    for (let i = 0; i < 5; i++) spawnBall(w, 40 + i * 20, 200, 30, -150);
    applyCapsule(w, 'multiball');
    expect(w.balls.count).toBe(TUNING.maxBalls);
    applyCapsule(w, 'multiball');
    expect(w.balls.count).toBe(TUNING.maxBalls);
    expect(w.balls.droppedSpawns).toBe(0);
  });

  it('capsules can still be caught while serving', () => {
    const w = setup();
    w.phase = 'serve';
    catchCapsule(w, 'wide');
    expect(w.run.effects.wide).toBe(20);
  });
});

describe('effect timers', () => {
  it('expire, emit effectEnded and play effect_end', () => {
    const w = setup();
    catchCapsule(w, 'fire');
    catchCapsule(w, 'wide');
    const ended = record(w, 'effectEnded');
    const sfx = sfxLog(w);
    step(w, 7.5);
    expect(ended).toEqual([]);
    step(w, 1);
    expect(ended).toEqual(['fire']);
    expect(sfx).toEqual(['effect_end']);
    expect(w.run.effects.fire).toBe(0);
    expect(w.run.effects.wide).toBeGreaterThan(0);
    step(w, 12);
    expect(ended).toEqual(['fire', 'wide']);
    step(w, 5);
    expect(ended).toEqual(['fire', 'wide']);
  });

  it('only count down during play', () => {
    const w = setup();
    applyCapsule(w, 'slow');
    for (const phase of ['serve', 'clear', 'over'] as const) {
      w.phase = phase;
      step(w, 2);
      expect(w.run.effects.slow).toBe(10);
    }
  });

  it('barrier is not on a timer', () => {
    const w = setup();
    applyCapsule(w, 'barrier');
    step(w, 60);
    expect(w.run.effects.barrier).toBe(1);
  });

  it('catch ending leaves stuck balls for the player to serve', () => {
    const w = setup();
    const b = spawnStuckBall(w)!;
    applyCapsule(w, 'catch');
    step(w, 16);
    expect(w.run.effects.catch).toBe(0);
    expect(b.stuck).toBe(true);
  });

  it.each(['levelStarted', 'lifeLost'] as const)('%s clears every effect', (type) => {
    const w = setup();
    for (const d of CAPSULE_DEFS) applyCapsule(w, d.kind);
    const ended = record(w, 'effectEnded');
    if (type === 'levelStarted') w.events.emit('levelStarted', { levelIndex: 0 });
    else w.events.emit('lifeLost', { livesLeft: 2 });
    expect(w.run.effects).toEqual({
      wide: 0,
      overcharge: 0,
      slow: 0,
      fire: 0,
      catch: 0,
      barrier: 0,
    });
    step(w, 1);
    expect(ended).toEqual([]);
  });
});

describe('module shape', () => {
  it('has one system and one layer at z 40', () => {
    expect(capsulesModule.systems).toHaveLength(1);
    expect(capsulesModule.layers).toHaveLength(1);
    expect(capsulesModule.layers![0]!.z).toBe(40);
  });
});
