import { describe, expect, it } from 'vitest';
import {
  BRICK_COLS,
  BRICK_H,
  BRICK_ROWS,
  BRICK_TOP,
  BRICK_W,
  PADDLE_Y,
  WORLD_H,
  WORLD_W,
} from '../../sim/types';
import { BRICKS, brickTypeOf } from '../bricks';
import { DEVICES } from '../devices';
import { TUNING } from '../tuning';
import { brickScoreSum } from './build';
import { LEVELS, MAINFRAME_BATTERIES, type DeviceDef, type LevelDef } from './index';

/** Design rule: layouts stop at row 15, leaving 110+ px of air above the paddle. */
const MAX_ROWS = 16;
const OPEN_SPACE = 110;
const BOSSES = ['sunspot', 'undertow', 'strobe', 'mainframe'];
const SONGS = ['zone1', 'zone2', 'zone3', 'zone4', 'core'];

function typeAt(level: LevelDef, col: number, row: number): number {
  return brickTypeOf(level.rows[row]?.[col] ?? '.');
}

function isSteel(level: LevelDef, col: number, row: number): boolean {
  return BRICKS[typeAt(level, col, row)]?.indestructible === true;
}

function destructibles(level: LevelDef): { col: number; row: number }[] {
  const out: { col: number; row: number }[] = [];
  for (let row = 0; row < level.rows.length; row++)
    for (let col = 0; col < BRICK_COLS; col++) {
      const def = BRICKS[typeAt(level, col, row)];
      if (def && !def.indestructible) out.push({ col, row });
    }
  return out;
}

/**
 * Cells a ball can get to from the paddle area. Everything but steel is
 * passable (a brick in the way can be broken), moves are 4-connected so a
 * diagonal squeeze between two steel corners does not count, and the strip
 * above row 0 is not used, so no level depends on it.
 */
function reachable(level: LevelDef): Set<number> {
  const seen = new Set<number>();
  const stack: number[] = [];
  for (let col = 0; col < BRICK_COLS; col++) stack.push(col + (BRICK_ROWS - 1) * BRICK_COLS);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen.has(i)) continue;
    const col = i % BRICK_COLS;
    const row = Math.floor(i / BRICK_COLS);
    if (isSteel(level, col, row)) continue;
    seen.add(i);
    if (col > 0) stack.push(i - 1);
    if (col < BRICK_COLS - 1) stack.push(i + 1);
    if (row > 0) stack.push(i - BRICK_COLS);
    if (row < BRICK_ROWS - 1) stack.push(i + BRICK_COLS);
  }
  return seen;
}

/** The solid part of a device: a bumper's post, or the small housing of a vent or vortex. */
function bodyRadius(d: DeviceDef): number {
  return d.kind === 'bumper' ? (d.radius ?? 7) : 5;
}

function overlapsBrick(level: LevelDef, d: DeviceDef): boolean {
  const r = bodyRadius(d);
  for (let row = 0; row < level.rows.length; row++)
    for (let col = 0; col < BRICK_COLS; col++) {
      if (!typeAt(level, col, row)) continue;
      const left = col * BRICK_W;
      const top = BRICK_TOP + row * BRICK_H;
      const dx = d.x - Math.max(left, Math.min(d.x, left + BRICK_W));
      const dy = d.y - Math.max(top, Math.min(d.y, top + BRICK_H));
      if (dx * dx + dy * dy < r * r) return true;
    }
  return false;
}

describe('campaign', () => {
  it('has 20 levels with ids 1-1 … 4-5 in order', () => {
    const ids: string[] = [];
    for (let z = 1; z <= 4; z++) for (let n = 1; n <= 5; n++) ids.push(`${z}-${n}`);
    expect(LEVELS.map((l) => l.id)).toEqual(ids);
    LEVELS.forEach((l, i) => expect(l.zone).toBe(Math.floor(i / 5) + 1));
  });

  it('has unique two-word names that fit the HUD', () => {
    expect(new Set(LEVELS.map((l) => l.name)).size).toBe(LEVELS.length);
    for (const l of LEVELS) {
      expect(l.name, l.id).toMatch(/^[A-Z]+ [A-Z]+$/);
      expect(`${l.id} ${l.name}`.length, l.id).toBeLessThanOrEqual(24);
    }
  });

  it('has distinct layouts', () => {
    expect(new Set(LEVELS.map((l) => l.rows.join('\n'))).size).toBe(LEVELS.length);
  });

  it('puts a core on the fifth level of each zone, and only there', () => {
    LEVELS.forEach((l, i) => {
      if (i % 5 === 4) expect(l.boss, l.id).toBe(BOSSES[Math.floor(i / 5)]);
      else expect(l.boss, l.id).toBeUndefined();
    });
  });

  it('uses the zone background and song, and the core song on cores', () => {
    for (const l of LEVELS) {
      expect(l.bg, l.id).toBe(`zone${l.zone}`);
      expect(l.song, l.id).toBe(l.boss ? 'core' : `zone${l.zone}`);
      expect(SONGS).toContain(l.song);
    }
  });

  it('ramps difficulty: ball speed 175 → 232, capsule rate 0.14 → 0.09', () => {
    expect(LEVELS[0]!.ballSpeed).toBe(175);
    expect(LEVELS.at(-1)!.ballSpeed).toBe(232);
    for (let i = 1; i < LEVELS.length; i++)
      expect(LEVELS[i]!.ballSpeed, LEVELS[i]!.id).toBeGreaterThan(LEVELS[i - 1]!.ballSpeed);
    expect(LEVELS[0]!.capsuleRate).toBe(0.14);
    expect(Math.min(...LEVELS.map((l) => l.capsuleRate!))).toBe(0.09);
    for (const l of LEVELS) {
      expect(l.capsuleRate!, l.id).toBeGreaterThanOrEqual(0.09);
      expect(l.capsuleRate!, l.id).toBeLessThanOrEqual(0.14);
    }
    const zoneMean = (z: number): number =>
      LEVELS.filter((l) => l.zone === z).reduce((s, l) => s + l.capsuleRate!, 0) / 5;
    for (let z = 2; z <= 4; z++) expect(zoneMean(z)).toBeLessThan(zoneMean(z - 1));
  });

  it('introduces each idea in its zone', () => {
    const chars = (z: number): string =>
      LEVELS.filter((l) => l.zone === z)
        .map((l) => l.rows.join(''))
        .join('');
    const kinds = (z: number): string[] =>
      LEVELS.filter((l) => l.zone === z).flatMap((l) => (l.devices ?? []).map((d) => d.kind));
    const pulsing = (z: number): boolean =>
      LEVELS.filter((l) => l.zone === z).some((l) => (l.devices ?? []).some((d) => d.on));

    expect(chars(1)).toMatch(/P/);
    expect(chars(1)).toMatch(/2/);
    expect(chars(1)).not.toMatch(/[#KBM3]/);
    expect(kinds(1)).toEqual([]);

    expect(chars(2)).toMatch(/#/);
    expect(chars(2)).toMatch(/K/);
    expect(chars(2)).not.toMatch(/[BM]/);
    expect(new Set(kinds(2))).toEqual(new Set(['vent']));

    expect(chars(3)).toMatch(/B/);
    expect(chars(3)).toMatch(/M/);
    expect(kinds(3)).toContain('vortex');
    expect(kinds(3)).toContain('bumper');
    for (let z = 1; z <= 3; z++) expect(pulsing(z)).toBe(false);

    expect(chars(4)).toMatch(/3/);
    expect(new Set(kinds(4))).toEqual(new Set(['vent', 'vortex', 'bumper']));
    expect(pulsing(4)).toBe(true);
  });
});

describe.each(LEVELS.map((l) => [l.id, l] as const))('level %s', (_id, level) => {
  it('has a well-formed layout', () => {
    expect(level.rows.length).toBeLessThanOrEqual(BRICK_ROWS);
    expect(level.rows.length).toBeLessThanOrEqual(MAX_ROWS);
    for (const line of level.rows) {
      expect(line).toHaveLength(BRICK_COLS);
      for (const ch of line) if (ch !== '.') expect(brickTypeOf(ch), `char "${ch}"`).not.toBe(0);
    }
  });

  it('leaves open space above the paddle', () => {
    const bottom = BRICK_TOP + level.rows.length * BRICK_H;
    expect(PADDLE_Y - bottom).toBeGreaterThanOrEqual(OPEN_SPACE);
  });

  it('has enough to break, and a star score of a decent combo run', () => {
    expect(destructibles(level).length).toBeGreaterThanOrEqual(20);
    const sum = brickScoreSum(level.rows);
    expect(level.starScore).toBeDefined();
    const star = level.starScore! - (level.boss ? TUNING.coreStarBonus : 0);
    expect(star / sum).toBeGreaterThan(TUNING.starScoreFactor - 0.1);
    expect(star / sum).toBeLessThan(TUNING.starScoreFactor + 0.1);
  });

  it('can be cleared: no brick is sealed behind steel', () => {
    const seen = reachable(level);
    for (const c of destructibles(level))
      expect(seen.has(c.col + c.row * BRICK_COLS), `brick ${c.col},${c.row}`).toBe(true);
  });

  it('keeps devices in the field, off the bricks and out of the paddle zone', () => {
    for (const d of level.devices ?? []) {
      const r = bodyRadius(d);
      const where = `${d.kind} at ${d.x},${d.y}`;
      expect(d.x - r, where).toBeGreaterThanOrEqual(0);
      expect(d.x + r, where).toBeLessThanOrEqual(WORLD_W);
      expect(d.y - r, where).toBeGreaterThanOrEqual(0);
      expect(d.y + r, where).toBeLessThanOrEqual(WORLD_H - OPEN_SPACE);
      expect(d.y + r, where).toBeLessThanOrEqual(PADDLE_Y - OPEN_SPACE);
      expect(overlapsBrick(level, d), where).toBe(false);
      if (d.power !== undefined) {
        expect(d.power, where).toBeGreaterThanOrEqual(60);
        expect(d.power, where).toBeLessThanOrEqual(220);
      }
      if (d.kind === 'vent') expect(d.dir, where).toBeDefined();
      if (d.kind === 'vortex') expect(d.spin, where).toBeDefined();
      expect(d.on === undefined, where).toBe(d.off === undefined);
    }
  });

  it('has no more devices than the game builds, and none blowing from inside a brick', () => {
    const devices = level.devices ?? [];
    expect(devices.length).toBeLessThanOrEqual(DEVICES.max);
    // The solver discards a force applied in a solid cell.
    const inBrick = (x: number, y: number): boolean =>
      typeAt(level, Math.floor(x / BRICK_W), Math.floor((y - BRICK_TOP) / BRICK_H)) !== 0;
    for (const d of devices) {
      const where = `${d.kind} at ${d.x},${d.y}`;
      if (d.kind === 'vent') {
        const dir = d.dir ?? 0;
        const mx = d.x + Math.cos(dir) * DEVICES.vent.mouth;
        const my = d.y + Math.sin(dir) * DEVICES.vent.mouth;
        expect(inBrick(mx, my), `${where}: mouth`).toBe(false);
      } else if (d.kind === 'vortex') {
        const ring = (d.radius ?? DEVICES.vortex.radius) * DEVICES.vortex.ring;
        for (let i = 0; i < DEVICES.vortex.points; i++) {
          const a = (i / DEVICES.vortex.points) * Math.PI * 2;
          const px = d.x + Math.cos(a) * ring;
          const py = d.y + Math.sin(a) * ring;
          expect(inBrick(px, py), `${where}: ring point ${i}`).toBe(false);
        }
      }
    }
  });

  it('keeps the middle open on core levels', () => {
    if (!level.boss) return;
    for (let row = 3; row <= 7; row++)
      for (let col = 3; col <= 8; col++)
        expect(typeAt(level, col, row), `cell ${col},${row}`).toBe(0);
    for (const d of level.devices ?? []) {
      const inside = d.x > 60 - 8 && d.x < 180 + 8 && d.y > 64 - 8 && d.y < 124 + 8;
      expect(inside, `${d.kind} in the core's space`).toBe(false);
    }
  });
});

describe('core levels', () => {
  it('3-5 has no bumpers: the Strobe brings its own', () => {
    const l = LEVELS.find((x) => x.id === '3-5')!;
    expect((l.devices ?? []).some((d) => d.kind === 'bumper')).toBe(false);
  });

  it('4-5 has exactly four batteries, exported for the Mainframe', () => {
    const l = LEVELS.find((x) => x.id === '4-5')!;
    expect(l.rows.join('').split('P').length - 1).toBe(4);
    expect(MAINFRAME_BATTERIES).toHaveLength(4);
    for (const c of MAINFRAME_BATTERIES) expect(l.rows[c.row]![c.col]).toBe('P');
  });
});
