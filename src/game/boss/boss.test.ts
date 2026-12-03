import { describe, expect, it } from 'vitest';
import {
  CORE,
  CORES,
  MAINFRAME,
  STROBE,
  SUNSPOT,
  UNDERTOW,
  type CoreId,
} from '../../content/bosses';
import { brickTypeOf } from '../../content/bricks';
import type { LevelDef } from '../../content/levels/types';
import type { GameEvents } from '../../engine/events';
import { brickAt, brickCenterX, brickCenterY, damageBrick, loadBricks } from '../../sim/bricks';
import { spawnBall } from '../../sim/spawn';
import { CELL, GRID_W, type Ball, type Collider } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { coreStateOf, type CoreState } from './core';
import { bossModule } from './index';

const DT = 1 / 60;
const IDS: readonly CoreId[] = ['sunspot', 'undertow', 'strobe', 'mainframe'];
const system = bossModule.systems![0]!;

/** A core level: bricks only outside the open middle (rows 3–7, columns 3–8). */
const ARENA = [
  'aaaaaaaaaaaa',
  'bbbbbbbbbbbb',
  'cccccccccccc',
  'ddd......ddd',
  'eee......eee',
  'fff......fff',
  'aaa......aaa',
  'bbb......bbb',
  'cccccccccccc',
];

/** The arena with four batteries in the top row. */
const BATTERY_ARENA = ['PaaPaaaaPaaP', ...ARENA.slice(1)];

interface Log {
  spawned: GameEvents['bossSpawned'][];
  hits: GameEvents['bossHit'][];
  defeated: GameEvents['bossDefeated'][];
  sfx: string[];
}

interface Rig {
  w: World;
  s: CoreState;
  log: Log;
}

function level(boss: string | undefined, rows: readonly string[]): LevelDef {
  return { id: 'test', name: 'TEST', zone: 1, rows, ballSpeed: 150, song: '', bg: '', boss };
}

/** What `startLevel` does, for a level object that is not in LEVELS. */
function loadLevel(w: World, def: LevelDef): void {
  w.level = def;
  w.colliders.length = 0;
  w.balls.clear();
  w.fluid.clear();
  loadBricks(w, def.rows);
  w.phase = 'play';
  w.events.emit('levelStarted', { levelIndex: 0 });
}

function start(boss: string | undefined, rows: readonly string[] = [], seed = 'cores'): Rig {
  const w = createWorld({ seed });
  bossModule.init!(w);
  const log: Log = { spawned: [], hits: [], defeated: [], sfx: [] };
  w.events.on('bossSpawned', (e) => log.spawned.push({ ...e }));
  w.events.on('bossHit', (e) => log.hits.push({ ...e }));
  w.events.on('bossDefeated', (e) => log.defeated.push({ ...e }));
  w.events.on('sfx', (e) => log.sfx.push(e.id));
  loadLevel(w, level(boss, rows));
  return { w, s: coreStateOf(w)!, log };
}

/** Fluid, then boss: the order the game runs them in. */
function step(w: World, seconds = DT, each?: () => void, fluid = true): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    w.tick++;
    w.time += DT;
    if (fluid) w.fluid.step(DT);
    system.update(w, DT);
    each?.();
  }
}

/** Long runs that only watch the core itself: the solver is most of the cost, so it sits out. */
function stepDry(w: World, seconds: number, each?: () => void): void {
  step(w, seconds, each, false);
}

function ballAt(w: World, x: number, y: number): Ball {
  return spawnBall(w, x, y, 0, -150)!;
}

/** Strikes the core from below with `ball`, the way the ball module will. */
function hit(w: World, s: CoreState, ball: Ball): void {
  ball.x = s.x;
  ball.y = s.y + s.collider.hh + ball.r;
  s.collider.onHit!(w, ball, s.collider);
}

/** Hits with a fresh ball each time, so the re-hit guard never applies. */
function hitTimes(w: World, s: CoreState, n: number): void {
  for (let i = 0; i < n; i++) {
    const b = ballAt(w, 0, 0);
    hit(w, s, b);
    w.balls.release(b);
    w.balls.compact();
  }
}

function solidCells(w: World): number {
  let n = 0;
  for (let i = 0; i < w.fluid.solid.length; i++) n += w.fluid.solid[i]!;
  return n;
}

function solidAt(w: World, x: number, y: number): boolean {
  return w.fluid.solid[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W] === 1;
}

function boxes(w: World): Collider[] {
  return w.colliders.filter((c) => c.shape === 'box');
}

describe.each(IDS)('%s: shared framework', (id) => {
  const def = CORES[id];

  it('spawns with one box collider, solid cells and a bossSpawned event', () => {
    const { w, s, log } = start(id);
    expect(log.spawned).toEqual([{ id, maxHp: def.hp }]);
    expect(boxes(w)).toHaveLength(1);
    const c = boxes(w)[0]!;
    expect(c).toBe(s.collider);
    expect(c.active).toBe(true);
    expect([c.hw, c.hh]).toEqual([def.hw, def.hh]);
    expect([c.x, c.y]).toEqual([s.x, s.y]);
    expect(solidCells(w)).toBe(((def.hw * 2) / CELL) * ((def.hh * 2) / CELL));
    expect(solidAt(w, s.x, s.y)).toBe(true);
  });

  it('takes 1 damage per hit (2 from a fire ball) and reports it', () => {
    const { w, s, log } = start(id);
    hitTimes(w, s, 1);
    expect(s.hp).toBe(def.hp - 1);
    expect(log.hits).toHaveLength(1);
    expect(log.hits[0]).toMatchObject({ id, hpLeft: def.hp - 1 });
    expect(log.sfx).toContain('boss_hit');
    expect(s.flash).toBeGreaterThan(0);
    w.run.effects.fire = 5;
    hitTimes(w, s, 1);
    expect(s.hp).toBe(def.hp - 3);
    expect(log.hits[1]!.hpLeft).toBe(def.hp - 3);
  });

  it('ignores a second hit from the same ball inside the guard window', () => {
    const { w, s } = start(id);
    const a = ballAt(w, 0, 0);
    const b = ballAt(w, 0, 0);
    hit(w, s, a);
    hit(w, s, a);
    expect(s.hp).toBe(def.hp - 1);
    step(w, CORE.hitGuard - 0.05);
    hit(w, s, a);
    expect(s.hp).toBe(def.hp - 1);
    // Another ball is not held back by the first one's guard.
    hit(w, s, b);
    expect(s.hp).toBe(def.hp - 2);
    step(w, 0.1);
    hit(w, s, a);
    expect(s.hp).toBe(def.hp - 3);
  });

  it('dies once: collider off and cells freed at once, bossDefeated after the sequence', () => {
    const { w, s, log } = start(id);
    hitTimes(w, s, def.hp);
    expect(s.hp).toBe(0);
    expect(log.hits.at(-1)!.hpLeft).toBe(0);
    expect(s.collider.active).toBe(false);
    expect(solidCells(w)).toBe(0);
    expect(log.sfx).toContain('boss_down');
    // More hits during the sequence change nothing.
    hitTimes(w, s, 3);
    expect(log.hits).toHaveLength(def.hp);

    step(w, CORE.deathTime - 0.1);
    expect(log.defeated).toHaveLength(0);
    let dye = 0;
    for (let i = 0; i < w.fluid.r.length; i++) dye += w.fluid.r[i]! + w.fluid.g[i]! + w.fluid.b[i]!;
    expect(dye).toBeGreaterThan(1);

    step(w, 0.2);
    expect(log.defeated).toHaveLength(1);
    expect(log.defeated[0]!.id).toBe(id);
    step(w, 5);
    expect(log.defeated).toHaveLength(1);
    expect(w.colliders.every((c) => !c.active)).toBe(true);
    expect(solidCells(w)).toBe(0);
  });

  it('stays inside the open middle for 120 s, in every phase', () => {
    const { w, s } = start(id);
    const b = CORE.bounds;
    let ticks = 0;
    const check = (): void => {
      const c = s.collider;
      expect(c.x - c.hw).toBeGreaterThanOrEqual(b.x0);
      expect(c.x + c.hw).toBeLessThanOrEqual(b.x1);
      expect(c.y - c.hh).toBeGreaterThanOrEqual(b.y0);
      expect(c.y + c.hh).toBeLessThanOrEqual(b.y1);
      // The snapped solid footprint too: nothing solid outside the middle.
      if (ticks++ % 20 !== 0) return;
      const f = w.fluid;
      for (let i = 0; i < f.solid.length; i++) {
        if (!f.solid[i]) continue;
        const x = (i % GRID_W) * CELL;
        const y = Math.floor(i / GRID_W) * CELL;
        expect(x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1, `solid cell at ${x},${y}`).toBe(
          true,
        );
      }
    };
    stepDry(w, 40, check);
    hitTimes(w, s, Math.ceil(def.hp * 0.45));
    stepDry(w, 40, check);
    hitTimes(w, s, Math.ceil(def.hp * 0.3));
    expect(s.alive).toBe(true);
    stepDry(w, 40, check);
  });

  it('never overlaps a brick, including the ones it places', () => {
    const { w, s } = start(id, ARENA);
    const overlap = (): void => {
      const c = s.collider;
      if (!c.active) return;
      for (let x = c.x - c.hw + 1; x < c.x + c.hw; x += 6) {
        for (let y = c.y - c.hh + 1; y < c.y + c.hh; y += 6) {
          const col = Math.floor(x / 20);
          const row = Math.floor((y - 28) / 12);
          expect(brickAt(w.bricks, col, row), `brick under the core at ${col},${row}`).toBe(0);
        }
      }
    };
    stepDry(w, 5, overlap);
    hitTimes(w, s, def.hp - 2);
    stepDry(w, 60, overlap);
  });
});

describe('level changes', () => {
  it('a level without a boss spawns nothing', () => {
    const { w, log } = start(undefined);
    step(w, 1);
    expect(w.colliders).toHaveLength(0);
    expect(log.spawned).toHaveLength(0);
    expect(solidCells(w)).toBe(0);
  });

  it('an unknown boss id spawns nothing', () => {
    const { w, log } = start('toString');
    expect(w.colliders).toHaveLength(0);
    expect(log.spawned).toHaveLength(0);
  });

  it('the next level replaces the core and resets it', () => {
    const { w, s, log } = start('sunspot');
    hitTimes(w, s, 5);
    step(w, 4);
    loadLevel(w, level('undertow', []));
    expect(log.spawned.map((e) => e.id)).toEqual(['sunspot', 'undertow']);
    expect(s.hp).toBe(UNDERTOW.def.hp);
    expect(boxes(w)).toHaveLength(1);
    expect(solidCells(w)).toBe(70);
    loadLevel(w, level(undefined, []));
    step(w, 1);
    expect(w.colliders).toHaveLength(0);
    expect(solidCells(w)).toBe(0);
    expect(log.defeated).toHaveLength(0);
  });

  it('is deterministic for a seed', () => {
    const run = (): number[] => {
      const { w, s } = start('strobe', [], 'same');
      const xs: number[] = [];
      stepDry(w, 30, () => xs.push(s.x));
      return xs;
    };
    expect(run()).toEqual(run());
  });
});

describe('sunspot', () => {
  it('sways between x 80 and 160', () => {
    const { w, s } = start('sunspot');
    let lo = Infinity;
    let hi = -Infinity;
    step(w, SUNSPOT.swayPeriod, () => {
      lo = Math.min(lo, s.x);
      hi = Math.max(hi, s.x);
    });
    expect(lo).toBeCloseTo(80, 0);
    expect(hi).toBeCloseTo(160, 0);
  });

  it('telegraphs with dye, then blows the plasma under it downward', () => {
    const { w, s, log } = start('sunspot');
    const t = SUNSPOT.downdraft[0]!;
    const under = (): number => w.fluid.sampleV(s.x, s.y + 40);
    const dyeUnder = (): number => {
      const i = Math.floor(s.x / CELL) + Math.floor((s.y + 22) / CELL) * GRID_W;
      return w.fluid.r[i]!;
    };
    step(w, t.first - 0.1);
    expect(Math.abs(under())).toBeLessThan(5);
    expect(dyeUnder()).toBeLessThan(0.01);
    expect(log.sfx).not.toContain('boss_attack');

    step(w, CORE.telegraph);
    expect(dyeUnder()).toBeGreaterThan(0.1);
    expect(Math.abs(under())).toBeLessThan(5);
    expect(log.sfx).not.toContain('boss_attack');

    step(w, 0.1 + t.dur * 0.75);
    expect(log.sfx).toContain('boss_attack');
    expect(under()).toBeGreaterThan(100);
    // Further down too: the column reaches into the field.
    expect(w.fluid.sampleV(s.x, s.y + 60)).toBeGreaterThan(60);

    // It stops: the draft has decayed before the next one.
    step(w, t.dur * 0.25 + 2);
    expect(under()).toBeLessThan(60);
  });

  it('blows every 5 s, and every 4 s below half hp', () => {
    const count = (hits: number): number => {
      const { w, s, log } = start('sunspot');
      hitTimes(w, s, hits);
      const before = log.sfx.length;
      stepDry(w, 21);
      return log.sfx.slice(before).filter((id) => id === 'boss_attack').length;
    };
    // Starts at 3.6 s: full hp fires at 3.6, 8.6, 13.6, 18.6.
    expect(count(0)).toBe(4);
    // Below half: 3.6, 7.6, 11.6, 15.6, 19.6 plus the brick rows at 4.6 and 16.6.
    expect(count(7)).toBe(7);
  });

  it('drops three pink bricks beneath itself below half hp, where there is room', () => {
    const { w, s } = start('sunspot', ARENA);
    const before = w.bricks.remaining;
    stepDry(w, 20);
    expect(w.bricks.remaining).toBe(before);
    hitTimes(w, s, 6);
    step(w, DT);
    expect(s.phase).toBe(1);
    step(w, SUNSPOT.bricks.first + CORE.telegraph + 0.1);
    expect(w.bricks.remaining).toBe(before + 3);
    const pink = brickTypeOf('a');
    const cols: number[] = [];
    for (let col = 3; col <= 8; col++) {
      if (brickAt(w.bricks, col, SUNSPOT.brickRow) === pink) cols.push(col);
    }
    expect(cols).toHaveLength(3);
    expect(cols[2]! - cols[0]!).toBe(2);
    expect(cols[0]).toBeGreaterThanOrEqual(3);
    expect(cols[2]).toBeLessThanOrEqual(8);
    // The row is full again only after it is cleared: no stacking.
    stepDry(w, SUNSPOT.bricks.every * 3);
    let placed = 0;
    for (let col = 3; col <= 8; col++) if (brickAt(w.bricks, col, SUNSPOT.brickRow)) placed++;
    expect(placed).toBeLessThanOrEqual(6);
    expect(w.bricks.remaining).toBe(before + placed);
  });

  it('never drops a brick onto a ball', () => {
    const { w, s } = start('sunspot');
    hitTimes(w, s, 6);
    // A ball parked in every candidate cell of the row.
    for (let col = 3; col <= 8; col++) {
      const b = ballAt(w, brickCenterX(col), brickCenterY(SUNSPOT.brickRow));
      b.vy = 0;
    }
    stepDry(w, 30);
    expect(w.bricks.remaining).toBe(0);
  });
});

describe('undertow', () => {
  it('spins the plasma around itself and reverses every 8 s', () => {
    const { w, s } = start('undertow');
    /** Clockwise (on screen) circulation, sampled outside the splat ring on four sides. */
    const swirl = (): number => {
      const f = w.fluid;
      const d = 44;
      return (
        f.sampleV(s.x + d, s.y) -
        f.sampleV(s.x - d, s.y) +
        f.sampleU(s.x, s.y - d) -
        f.sampleU(s.x, s.y + d)
      );
    };
    step(w, 4);
    const first = swirl();
    expect(Math.abs(first)).toBeGreaterThan(80);
    step(w, UNDERTOW.vortexFlipEvery);
    const second = swirl();
    expect(Math.abs(second)).toBeGreaterThan(80);
    expect(Math.sign(second)).toBe(-Math.sign(first));
  });

  it('pulls plasma in from the sides, then flings it out', () => {
    const { w, s } = start('undertow');
    const U = UNDERTOW;
    /** Mean outward flow along x at the two flanks. */
    const outward = (): number => {
      const d = 40;
      return (w.fluid.sampleU(s.x + d, s.y) - w.fluid.sampleU(s.x - d, s.y)) / 2;
    };
    step(w, U.pulse.first + CORE.telegraph + U.pullTime - 0.05);
    expect(outward()).toBeLessThan(-40);
    step(w, 0.05 + (U.pulse.dur - U.pullTime));
    expect(outward()).toBeGreaterThan(60);
  });

  it('drifts in a figure-eight', () => {
    const { w, s } = start('undertow');
    let lo = Infinity;
    let hi = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    step(w, UNDERTOW.period, () => {
      lo = Math.min(lo, s.x);
      hi = Math.max(hi, s.x);
      top = Math.min(top, s.y);
      bottom = Math.max(bottom, s.y);
    });
    expect(hi - lo).toBeCloseTo(UNDERTOW.ax * 2, 0);
    expect(bottom - top).toBeCloseTo(UNDERTOW.ay * 2, 0);
    expect(s.x).toBeCloseTo(UNDERTOW.cx, 0);
  });

  it('closes steel shutters at 2/3 and 1/3 hp, after a telegraph', () => {
    const { w, s } = start('undertow', ARENA);
    const steel = brickTypeOf('#');
    const remaining = w.bricks.remaining;
    const count = (): number => {
      let n = 0;
      for (const set of UNDERTOW.shutters) {
        for (const c of set.cells) if (brickAt(w.bricks, c.col, c.row) === steel) n++;
      }
      return n;
    };
    step(w, 10);
    expect(count()).toBe(0);
    hitTimes(w, s, 6);
    step(w, CORE.telegraph - 0.1);
    expect(count()).toBe(0);
    step(w, 0.2);
    expect(count()).toBe(2);
    step(w, 10);
    expect(count()).toBe(2);
    hitTimes(w, s, 5);
    step(w, CORE.telegraph + 0.1);
    expect(count()).toBe(4);
    // Steel does not count toward the clear.
    expect(w.bricks.remaining).toBe(remaining);
  });

  it('waits for a ball to leave a shutter cell', () => {
    const { w, s } = start('undertow');
    const steel = brickTypeOf('#');
    const cell = UNDERTOW.shutters[0]!.cells[0]!;
    const other = UNDERTOW.shutters[0]!.cells[1]!;
    const b = ballAt(w, brickCenterX(cell.col), brickCenterY(cell.row));
    hitTimes(w, s, 6);
    step(w, 2);
    expect(brickAt(w.bricks, cell.col, cell.row)).toBe(0);
    expect(brickAt(w.bricks, other.col, other.row)).toBe(steel);
    b.x = 20;
    b.y = 300;
    step(w, DT * 2);
    expect(brickAt(w.bricks, cell.col, cell.row)).toBe(steel);
  });
});

describe('strobe', () => {
  it('pushes its two bumpers and lights them on a hit', () => {
    const { w, s, log } = start('strobe');
    const circles = w.colliders.filter((c) => c.shape === 'circle');
    expect(circles).toHaveLength(2);
    for (const c of circles) {
      expect(c.active).toBe(true);
      expect(c.r).toBe(STROBE.bumperR);
      expect(c.kick).toBe(STROBE.bumperKick);
    }
    circles[1]!.onHit!(w, ballAt(w, 0, 0), circles[1]!);
    expect(s.bumperFlash[1]).toBeGreaterThan(0);
    expect(s.bumperFlash[0]).toBe(0);
    expect(log.sfx).toContain('bumper');
    expect(s.hp).toBe(STROBE.def.hp);
    step(w, 0.5);
    expect(s.bumperFlash[1]).toBeLessThanOrEqual(0);
  });

  it('is lit for 3.5 s, then dark and unhittable for 1.2 s while it changes socket', () => {
    const { w, s } = start('strobe');
    const from = s.x;
    expect(STROBE.sockets).toContain(from);
    step(w, STROBE.litTime - 0.1);
    expect(s.collider.active).toBe(true);
    expect(s.x).toBe(from);

    step(w, 0.2);
    expect(s.ghost).toBe(true);
    expect(s.collider.active).toBe(false);
    expect(solidCells(w)).toBe(0);
    expect(s.x).not.toBe(from);
    expect(STROBE.sockets).toContain(s.x);
    // Even a direct call does nothing while it is dark.
    hitTimes(w, s, 3);
    expect(s.hp).toBe(STROBE.def.hp);

    step(w, STROBE.darkTime - 0.2);
    expect(s.collider.active).toBe(false);
    step(w, 0.2);
    expect(s.ghost).toBe(false);
    expect(s.collider.active).toBe(true);
    expect([s.collider.x, s.collider.y]).toEqual([s.x, STROBE.y]);
    expect(solidAt(w, s.x, s.y)).toBe(true);
    hitTimes(w, s, 1);
    expect(s.hp).toBe(STROBE.def.hp - 1);
  });

  it('visits every socket', () => {
    const { w, s } = start('strobe');
    const seen = new Set<number>();
    stepDry(w, 60, () => seen.add(s.x));
    expect([...seen].sort((a, b) => a - b)).toEqual([...STROBE.sockets]);
  });

  it('lands with a sideways shockwave', () => {
    const { w, s, log } = start('strobe');
    step(w, STROBE.litTime + STROBE.darkTime - 0.1);
    expect(log.sfx).not.toContain('boss_attack');
    const d = STROBE.def.hw + 22;
    expect(Math.abs(w.fluid.sampleU(s.x + d, s.y))).toBeLessThan(10);
    step(w, 0.1 + STROBE.shockTime);
    expect(log.sfx).toContain('boss_attack');
    expect(w.fluid.sampleU(s.x + d, s.y)).toBeGreaterThan(80);
    expect(w.fluid.sampleU(s.x - d, s.y)).toBeLessThan(-80);
  });

  it('does not land on a ball', () => {
    const { w, s } = start('strobe');
    step(w, STROBE.litTime + 0.1);
    const b = ballAt(w, s.x + 4, s.y - 3);
    b.vy = 0;
    step(w, STROBE.darkTime + 1);
    expect(s.ghost).toBe(true);
    b.x = 20;
    b.y = 300;
    step(w, DT * 2);
    expect(s.ghost).toBe(false);
  });
});

describe('mainframe', () => {
  it('has no shield when the level has no plasma cells', () => {
    const { w, s } = start('mainframe', ARENA);
    expect(s.shielded).toBe(false);
    hitTimes(w, s, 1);
    expect(s.hp).toBe(MAINFRAME.def.hp - 1);
  });

  it('is shielded until every battery is broken', () => {
    const { w, s, log } = start('mainframe', BATTERY_ARENA);
    expect(s.shielded).toBe(true);
    expect(s.batteryCount).toBe(4);
    expect(s.phase).toBe(0);
    hitTimes(w, s, 3);
    expect(s.hp).toBe(MAINFRAME.def.hp);
    expect(log.hits).toHaveLength(0);
    expect(log.sfx.filter((id) => id === 'steel_hit')).toHaveLength(3);
    expect(log.sfx).not.toContain('boss_hit');

    const cols = [0, 3, 8];
    for (const col of cols) damageBrick(w, col, 0, 1, 'ball');
    step(w, 1);
    expect(s.shielded).toBe(true);
    hitTimes(w, s, 1);
    expect(s.hp).toBe(MAINFRAME.def.hp);

    damageBrick(w, 11, 0, 1, 'ball');
    step(w, DT);
    expect(s.shielded).toBe(false);
    expect(s.phase).toBe(1);
    hitTimes(w, s, 1);
    expect(s.hp).toBe(MAINFRAME.def.hp - 1);
    expect(log.hits).toHaveLength(1);
  });

  it('only the starting cells are batteries', () => {
    const { w, s } = start('mainframe', BATTERY_ARENA);
    for (const col of [0, 3, 8, 11]) damageBrick(w, col, 0, 1, 'ball');
    // A cell brick that turns up elsewhere later does not bring the shield back.
    loadBricksCell(w, 5, 10);
    step(w, 1);
    expect(s.shielded).toBe(false);
  });

  it('runs its side vents only once the shield is down, reversing each cycle', () => {
    const shielded = start('mainframe', BATTERY_ARENA);
    step(shielded.w, 6);
    const sx = shielded.s.x;
    expect(Math.abs(shielded.w.fluid.sampleU(sx + 50, MAINFRAME.y - 4))).toBeLessThan(15);

    const { w, s } = start('mainframe');
    const M = MAINFRAME;
    const cross = (): number =>
      (w.fluid.sampleU(s.x - 44, s.y) + w.fluid.sampleU(s.x + 44, s.y)) / 2;
    step(w, M.vent.first + CORE.telegraph + 3);
    const first = cross();
    expect(Math.abs(first)).toBeGreaterThan(60);
    step(w, M.vent.every);
    const second = cross();
    expect(Math.abs(second)).toBeGreaterThan(60);
    expect(Math.sign(second)).toBe(-Math.sign(first));
  });

  it('blows a downdraft', () => {
    const { w, s } = start('mainframe');
    const t = MAINFRAME.downdraft[1]!;
    step(w, t.first + CORE.telegraph + t.dur * 0.8);
    expect(w.fluid.sampleV(s.x, s.y + 40)).toBeGreaterThan(100);
  });

  it('rebuilds a chrome row above itself below a third of its hp', () => {
    const { w, s } = start('mainframe', ARENA);
    const chrome = brickTypeOf('2');
    const row = (): number => {
      let n = 0;
      for (let col = 0; col < 12; col++)
        if (brickAt(w.bricks, col, MAINFRAME.rebuildRow) === chrome) n++;
      return n;
    };
    hitTimes(w, s, Math.ceil((MAINFRAME.def.hp * 2) / 3) - 1);
    stepDry(w, 25);
    expect(s.phase).toBe(1);
    expect(row()).toBe(0);
    hitTimes(w, s, 1);
    step(w, DT);
    expect(s.phase).toBe(2);
    const before = w.bricks.remaining;
    step(w, MAINFRAME.rebuild.first + CORE.telegraph + 0.1);
    expect(row()).toBe(6);
    expect(w.bricks.remaining).toBe(before + 6);
    // Break two; only those come back on the next cycle.
    damageBrick(w, 4, MAINFRAME.rebuildRow, 9, 'ball');
    damageBrick(w, 7, MAINFRAME.rebuildRow, 9, 'ball');
    expect(row()).toBe(4);
    step(w, MAINFRAME.rebuild.every);
    expect(row()).toBe(6);
    expect(w.bricks.remaining).toBe(before + 6);
  });
});

function loadBricksCell(w: World, col: number, row: number): void {
  // Placed through the lattice API the way a script would.
  w.bricks.type[col + row * 12] = brickTypeOf('P');
  w.bricks.hp[col + row * 12] = 1;
}
