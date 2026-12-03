import { describe, expect, it } from 'vitest';
import { BRICK_FX, BRICKS, brickTypeOf } from '../../content/bricks';
import { brickAt, brickCenterX, brickCenterY, damageBrick, loadBricks } from '../../sim/bricks';
import { spawnBall } from '../../sim/spawn';
import { createWorld, type World } from '../../sim/world';
import { bricksModule, litFuses } from './index';

const DT = 1 / 60;
const system = bricksModule.systems![0]!;
const FUSE_TICKS = Math.ceil(BRICK_FX.bombFuse / DT - 1e-6);

function setup(rows: readonly string[]): World {
  const w = createWorld({ seed: 'bricks' });
  bricksModule.init!(w);
  loadBricks(w, rows);
  w.phase = 'play';
  return w;
}

function step(w: World, seconds = DT): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    system.update(w, DT);
    w.balls.compact();
  }
}

function sfxLog(w: World): string[] {
  const out: string[] = [];
  w.events.on('sfx', (e) => out.push(e.id));
  return out;
}

function count<K extends 'shake' | 'hitstop' | 'brickDestroyed'>(w: World, type: K): () => number {
  let n = 0;
  w.events.on(type, () => n++);
  return () => n;
}

/** Layout of what is left, in the characters the level was written with. */
function layout(w: World, rows: number, cols: number): string[] {
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) line += BRICKS[brickAt(w.bricks, c, r)]?.ch ?? '.';
    out.push(line);
  }
  return out;
}

function fieldEnergy(w: World): number {
  let e = 0;
  const { u, v } = w.fluid;
  for (let i = 0; i < u.length; i++) e += u[i]! * u[i]! + v[i]! * v[i]!;
  return e;
}

function dyeTotal(w: World): number {
  let d = 0;
  const { r, g, b } = w.fluid;
  for (let i = 0; i < r.length; i++) d += r[i]! + g[i]! + b[i]!;
  return d;
}

function maxSpeed(w: World): number {
  let m = 0;
  const { u, v } = w.fluid;
  for (let i = 0; i < u.length; i++) m = Math.max(m, Math.hypot(u[i]!, v[i]!));
  return m;
}

describe('bomb', () => {
  it('waits out its fuse, then destroys the 8 neighbours and nothing further', () => {
    const w = setup(['aaaaa', 'aaaaa', 'aaBaa', 'aaaaa', 'aaaaa']);
    const sfx = sfxLog(w);
    const shakes = count(w, 'shake');
    const hitstops = count(w, 'hitstop');
    damageBrick(w, 2, 2, 1, 'ball');
    expect(litFuses(w)).toBe(1);
    step(w, BRICK_FX.bombFuse - DT);
    expect(layout(w, 5, 5)).toEqual(['aaaaa', 'aaaaa', 'aa.aa', 'aaaaa', 'aaaaa']);
    expect(sfx).not.toContain('bomb');
    step(w);
    expect(layout(w, 5, 5)).toEqual(['aaaaa', 'a...a', 'a...a', 'a...a', 'aaaaa']);
    expect(litFuses(w)).toBe(0);
    expect(sfx.filter((s) => s === 'bomb')).toHaveLength(1);
    expect(shakes()).toBe(1);
    expect(hitstops()).toBe(1);
    expect(sfx).not.toContain('brick_break');
    step(w, 0.5);
    expect(layout(w, 5, 5)).toEqual(['aaaaa', 'a...a', 'a...a', 'a...a', 'aaaaa']);
  });

  it('chains through an adjacent bomb one fuse later, not in the same blast', () => {
    const w = setup(['aaaaaa', 'aBBaaa', 'aaaaaa']);
    const sfx = sfxLog(w);
    damageBrick(w, 1, 1, 1, 'ball');
    step(w, BRICK_FX.bombFuse);
    // First blast: the second bomb is broken and lit, its far neighbours still stand.
    expect(layout(w, 3, 6)).toEqual(['...aaa', '...aaa', '...aaa']);
    expect(litFuses(w)).toBe(1);
    step(w, BRICK_FX.bombFuse);
    expect(layout(w, 3, 6)).toEqual(['....aa', '....aa', '....aa']);
    expect(litFuses(w)).toBe(0);
    expect(sfx.filter((s) => s === 'bomb')).toHaveLength(2);
  });

  it('does not break steel or chain through it', () => {
    const w = setup(['aaaaa', '#####', 'aBa#B', '#####', 'aaaaa']);
    const sfx = sfxLog(w);
    damageBrick(w, 1, 2, 1, 'ball');
    step(w, 1);
    expect(layout(w, 5, 5)).toEqual(['aaaaa', '#####', '...#B', '#####', 'aaaaa']);
    expect(sfx.filter((s) => s === 'bomb')).toHaveLength(1);
    expect(sfx).toContain('steel_hit');
  });

  it('wears down multi-hp neighbours instead of sparing them', () => {
    const w = setup(['3B2']);
    damageBrick(w, 1, 0, 1, 'ball');
    step(w, BRICK_FX.bombFuse);
    expect(layout(w, 1, 3)).toEqual(['...']);
  });

  it('a long chain of bombs clears one link per fuse and ends with nothing lit', () => {
    const w = setup(['BBBBBBBBBBBB']);
    const destroyed = count(w, 'brickDestroyed');
    damageBrick(w, 0, 0, 1, 'ball');
    for (let i = 0; i < FUSE_TICKS * 3; i++) step(w);
    expect(destroyed()).toBe(4);
    step(w, 2);
    expect(w.bricks.remaining).toBe(0);
    expect(litFuses(w)).toBe(0);
  });

  it('a lit fuse is dropped when a new level starts', () => {
    const w = setup(['aBa']);
    damageBrick(w, 1, 0, 1, 'ball');
    loadBricks(w, ['aaa']);
    w.events.emit('levelStarted', { levelIndex: 1 });
    step(w, 1);
    expect(layout(w, 1, 3)).toEqual(['aaa']);
  });

  it('pushes plasma and orange dye out of the crater', () => {
    const w = setup(['aaa', 'aBa', 'aaa']);
    damageBrick(w, 1, 1, 1, 'ball');
    step(w, BRICK_FX.bombFuse - DT);
    const before = fieldEnergy(w);
    step(w);
    expect(fieldEnergy(w)).toBeGreaterThan(before * 4);
    w.fluid.step(DT);
    expect(maxSpeed(w)).toBeGreaterThan(40);
    const f = w.fluid;
    const c = Math.floor(brickCenterX(1) / f.cell) + Math.floor(brickCenterY(1) / f.cell) * f.w;
    expect(f.r[c]!).toBeGreaterThan(f.b[c]! * 2);
  });
});

describe('prism', () => {
  it('adds exactly one ball at the brick, same speed, mirrored', () => {
    const w = setup(['aMa']);
    const sfx = sfxLog(w);
    const ball = spawnBall(w, 30, 50, 90, -120)!;
    damageBrick(w, 1, 0, 1, 'ball', ball);
    expect(w.balls.count).toBe(2);
    const extra = w.balls.items[1]!;
    expect(extra.x).toBe(brickCenterX(1));
    expect(extra.y).toBe(brickCenterY(0));
    expect(extra.vx).toBeCloseTo(-90);
    expect(extra.vy).toBeCloseTo(-120);
    expect(extra.stuck).toBe(false);
    expect(sfx).toEqual(['prism']);
    step(w, 1);
    expect(w.balls.count).toBe(2);
  });

  it('leans a near-vertical split aside without changing its speed', () => {
    const w = setup(['M']);
    const ball = spawnBall(w, 10, 50, 2, -150)!;
    damageBrick(w, 0, 0, 1, 'ball', ball);
    const extra = w.balls.items[1]!;
    const speed = Math.hypot(2, 150);
    expect(Math.hypot(extra.vx, extra.vy)).toBeCloseTo(speed);
    expect(extra.vx).toBeCloseTo(-BRICK_FX.prismMinSpread * speed);
    expect(extra.vy).toBeLessThan(0);
  });

  it('adds nothing when no ball broke it, or when the pool is full', () => {
    const w = setup(['MMM']);
    damageBrick(w, 0, 0, 9, 'bomb');
    expect(w.balls.count).toBe(0);
    let ball = spawnBall(w, 10, 50, 60, -100)!;
    while (w.balls.count < w.balls.capacity) ball = spawnBall(w, 10, 50, 60, -100)!;
    damageBrick(w, 1, 0, 1, 'ball', ball);
    expect(w.balls.count).toBe(w.balls.capacity);
  });
});

describe('cell', () => {
  it('bursts force and dye into the fluid, far more than a plain brick', () => {
    const plain = setup(['.....', '..e..']);
    damageBrick(plain, 2, 1, 1, 'ball');
    const cell = setup(['.....', '..P..']);
    const sfx = sfxLog(cell);
    const shakes = count(cell, 'shake');
    damageBrick(cell, 2, 1, 1, 'ball');
    expect(sfx).toEqual(['cell_burst']);
    expect(shakes()).toBe(1);
    expect(fieldEnergy(plain)).toBeGreaterThan(0);
    expect(dyeTotal(plain)).toBeGreaterThan(0);
    expect(fieldEnergy(cell)).toBeGreaterThan(fieldEnergy(plain) * 20);
    expect(dyeTotal(cell)).toBeGreaterThan(dyeTotal(plain) * 4);

    // The shove must survive the solver's projection, not just sit in the arrays.
    cell.fluid.step(DT);
    plain.fluid.step(DT);
    expect(maxSpeed(plain)).toBeGreaterThan(5);
    expect(maxSpeed(cell)).toBeGreaterThan(60);
    const x = brickCenterX(2);
    const y = brickCenterY(1);
    // Outward on both sides.
    expect(cell.fluid.sampleU(x + BRICK_FX.cellRing, y)).toBeGreaterThan(20);
    expect(cell.fluid.sampleU(x - BRICK_FX.cellRing, y)).toBeLessThan(-20);
    expect(cell.fluid.sampleV(x, y + BRICK_FX.cellRing)).toBeGreaterThan(20);
  });

  it('a walled-in cell still leaves its dye in its own cells', () => {
    const w = setup(['###', '#P#', '###']);
    damageBrick(w, 1, 1, 1, 'ball');
    expect(dyeTotal(w)).toBeGreaterThan(0);
    const f = w.fluid;
    for (let i = 0; i < f.solid.length; i++) {
      if (f.solid[i]) expect(f.r[i]! + f.g[i]! + f.b[i]!).toBe(0);
    }
  });
});

describe('hits', () => {
  it('flash decays to zero', () => {
    const w = setup(['3#']);
    damageBrick(w, 0, 0, 1, 'ball');
    damageBrick(w, 1, 0, 1, 'ball');
    expect(w.bricks.flash[0]).toBeGreaterThan(0);
    step(w);
    expect(w.bricks.flash[0]).toBeGreaterThan(0);
    expect(w.bricks.flash[0]).toBeLessThan(0.1);
    step(w, 0.15);
    expect(w.bricks.flash[0]).toBe(0);
    expect(w.bricks.flash[1]).toBe(0);
  });

  it('non-lethal hits knock, steel tinks, and breaking is left to the director', () => {
    const w = setup(['2#a']);
    const sfx = sfxLog(w);
    damageBrick(w, 0, 0, 1, 'ball');
    damageBrick(w, 1, 0, 1, 'ball');
    damageBrick(w, 0, 0, 1, 'ball');
    damageBrick(w, 2, 0, 1, 'ball');
    expect(sfx).toEqual(['brick_hit', 'steel_hit']);
  });

  it('destroying the last brick leaves remaining at 0', () => {
    const w = setup(['a#', 'PB', 'MK']);
    expect(w.bricks.remaining).toBe(5);
    const ball = spawnBall(w, 10, 80, 60, -100)!;
    for (const [c, r] of [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      damageBrick(w, c, r, 1, 'ball', ball);
    }
    expect(w.bricks.remaining).toBe(1);
    damageBrick(w, 1, 1, 1, 'ball', ball);
    expect(w.bricks.remaining).toBe(0);
    step(w, 1);
    expect(w.bricks.remaining).toBe(0);
    expect(brickAt(w.bricks, 1, 0)).toBe(brickTypeOf('#'));
  });
});

describe('module', () => {
  it('keeps separate state per world', () => {
    const a = setup(['B']);
    const b = setup(['B']);
    damageBrick(a, 0, 0, 1, 'ball');
    expect(litFuses(a)).toBe(1);
    expect(litFuses(b)).toBe(0);
  });

  it('has one system and one layer at z 30', () => {
    expect(bricksModule.systems).toHaveLength(1);
    expect(bricksModule.layers).toHaveLength(1);
    expect(bricksModule.layers![0]!.z).toBe(30);
  });
});
