import { describe, expect, it } from 'vitest';
import { DEVICES } from '../../content/devices';
import type { DeviceDef, LevelDef } from '../../content/levels/types';
import { spawnBall } from '../../sim/spawn';
import type { Collider } from '../../sim/types';
import { createWorld, type World } from '../../sim/world';
import { deviceAt, deviceCount, devicesModule, pulseLevel } from './index';

const DT = 1 / 60;
const system = devicesModule.systems![0]!;

function levelWith(devices: readonly DeviceDef[], zone = 1): LevelDef {
  return { id: 't', name: 'T', zone, rows: [], devices, ballSpeed: 150, song: '', bg: '' };
}

/** What the director does on a level load, minus bricks and balls. */
function load(w: World, devices: readonly DeviceDef[], zone = 1): void {
  w.level = levelWith(devices, zone);
  w.colliders.length = 0;
  w.fluid.clear();
  w.events.emit('levelStarted', { levelIndex: 0 });
}

function setup(devices: readonly DeviceDef[], zone = 1): World {
  const w = createWorld({ seed: 'dev' });
  devicesModule.init!(w);
  load(w, devices, zone);
  return w;
}

function step(w: World, seconds: number, each?: () => void): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    w.tick++;
    w.time += DT;
    system.update(w, DT);
    w.fluid.step(DT);
    each?.();
  }
}

/** Mean of `sample` over `seconds` of stepping. */
function average(w: World, seconds: number, sample: () => number): number {
  let sum = 0;
  let n = 0;
  step(w, seconds, () => {
    sum += sample();
    n++;
  });
  return sum / n;
}

/** Mean clockwise (on screen) speed at `points` points on a ring around (x, y). */
function swirl(w: World, x: number, y: number, ring: number, points = 4): number {
  let sum = 0;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const px = x + Math.cos(a) * ring;
    const py = y + Math.sin(a) * ring;
    sum += -Math.sin(a) * w.fluid.sampleU(px, py) + Math.cos(a) * w.fluid.sampleV(px, py);
  }
  return sum / points;
}

function maxDye(w: World): number {
  const f = w.fluid;
  let m = 0;
  for (let i = 0; i < f.r.length; i++) m = Math.max(m, f.r[i]!, f.g[i]!, f.b[i]!);
  return m;
}

describe('vent', () => {
  it('blows along dir at about the requested speed', () => {
    const w = setup([{ kind: 'vent', x: 120, y: 200 }]);
    step(w, 3);
    const mouth = average(w, 2, () => w.fluid.sampleU(126, 200));
    expect(mouth).toBeGreaterThan(DEVICES.vent.power * 0.65);
    expect(mouth).toBeLessThan(DEVICES.vent.power * 1.35);
    expect(w.fluid.sampleU(150, 200)).toBeGreaterThan(60);
    expect(Math.abs(w.fluid.sampleV(126, 200))).toBeLessThan(25);
  });

  it.each([
    [60, 12],
    [200, 12],
    [120, 20],
    [160, 8],
  ])('power %i radius %i lands within 35%%', (power, radius) => {
    const w = setup([{ kind: 'vent', x: 120, y: 200, dir: Math.PI / 2, power, radius }]);
    step(w, 3);
    const mouth = average(w, 2, () => w.fluid.sampleV(120, 206));
    expect(mouth).toBeGreaterThan(power * 0.65);
    expect(mouth).toBeLessThan(power * 1.35);
  });

  it('follows dir', () => {
    const w = setup([{ kind: 'vent', x: 120, y: 200, dir: -Math.PI / 2 }]);
    step(w, 2);
    expect(w.fluid.sampleV(120, 190)).toBeLessThan(-60);
    expect(Math.abs(w.fluid.sampleU(120, 190))).toBeLessThan(25);
  });

  it('tints the plasma faintly in its color and marks nothing solid', () => {
    const w = setup([{ kind: 'vent', x: 120, y: 200, dye: [0, 1, 0] }]);
    step(w, 4);
    const peak = maxDye(w);
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThan(0.7);
    const c = Math.floor(132 / 4) + Math.floor(200 / 4) * w.fluid.w;
    expect(w.fluid.g[c]).toBeGreaterThan(0.1);
    expect(w.fluid.r[c]).toBe(0);
    expect(w.fluid.solid.some((s) => s !== 0)).toBe(false);
    expect(w.colliders.length).toBe(0);
  });

  it('defaults its dye to the zone accent', () => {
    const w = setup([{ kind: 'vent', x: 120, y: 200 }], 2);
    const d = deviceAt(w, 0)!;
    expect([d.dyeR, d.dyeG, d.dyeB]).toEqual([...DEVICES.zoneDye[1]!]);
  });

  it('pulses: blows in the on phase, rests in the off phase', () => {
    const w = setup([{ kind: 'vent', x: 120, y: 200, on: 1, off: 3 }]);
    step(w, 0.9);
    const blowing = w.fluid.sampleU(126, 200);
    expect(blowing).toBeGreaterThan(60);
    expect(deviceAt(w, 0)!.level).toBeGreaterThan(0);
    step(w, 0.2);
    // Off phase: nothing is added, so the dye total can only fall.
    let off = true;
    let dye = Infinity;
    step(w, 2.8, () => {
      if (deviceAt(w, 0)!.level !== 0) off = false;
      let sum = 0;
      for (let i = 0; i < w.fluid.r.length; i++) sum += w.fluid.r[i]!;
      if (sum > dye + 1e-6) off = false;
      dye = sum;
    });
    expect(off).toBe(true);
    expect(w.fluid.sampleU(126, 200)).toBeLessThan(blowing * 0.25);
    step(w, 0.6);
    expect(deviceAt(w, 0)!.level).toBe(1);
  });

  it('ramps over 0.3 s', () => {
    expect(pulseLevel(0, 2, 4)).toBe(0);
    expect(pulseLevel(0.15, 2, 4)).toBeCloseTo(0.5);
    expect(pulseLevel(0.3, 2, 4)).toBe(1);
    expect(pulseLevel(1, 2, 4)).toBe(1);
    expect(pulseLevel(1.85, 2, 4)).toBeCloseTo(0.5);
    expect(pulseLevel(2, 2, 4)).toBe(0);
    expect(pulseLevel(3.9, 2, 4)).toBe(0);
    expect(pulseLevel(4.15, 2, 4)).toBeCloseTo(0.5);
    expect(pulseLevel(123, 0, 0)).toBe(1);
  });
});

describe('vortex', () => {
  it('turns clockwise at about the requested speed', () => {
    const w = setup([{ kind: 'vortex', x: 120, y: 200 }]);
    step(w, 3);
    const ring = DEVICES.vortex.radius * DEVICES.vortex.ring;
    const speed = average(w, 2, () => swirl(w, 120, 200, ring, 12));
    expect(speed).toBeGreaterThan(DEVICES.vortex.power * 0.65);
    expect(speed).toBeLessThan(DEVICES.vortex.power * 1.35);
    // Each of four points on its own: right goes down, bottom goes left, and so on.
    expect(w.fluid.sampleV(120 + ring, 200)).toBeGreaterThan(40);
    expect(w.fluid.sampleU(120, 200 + ring)).toBeLessThan(-40);
    expect(w.fluid.sampleV(120 - ring, 200)).toBeLessThan(-40);
    expect(w.fluid.sampleU(120, 200 - ring)).toBeGreaterThan(40);
    // Still turning, slower, at its full reach.
    expect(swirl(w, 120, 200, DEVICES.vortex.radius, 12)).toBeGreaterThan(20);
  });

  it('spin -1 turns counter-clockwise', () => {
    const w = setup([{ kind: 'vortex', x: 120, y: 200, spin: -1 }]);
    step(w, 3);
    const ring = DEVICES.vortex.radius * DEVICES.vortex.ring;
    expect(w.fluid.sampleV(120 + ring, 200)).toBeLessThan(-40);
    expect(w.fluid.sampleU(120, 200 + ring)).toBeGreaterThan(40);
    expect(w.fluid.sampleV(120 - ring, 200)).toBeGreaterThan(40);
    expect(w.fluid.sampleU(120, 200 - ring)).toBeLessThan(-40);
    expect(deviceAt(w, 0)!.anim).toBeLessThan(0);
  });

  it.each([
    [60, 36],
    [200, 36],
    [120, 24],
    [150, 48],
  ])('power %i radius %i lands within 35%%', (power, radius) => {
    const w = setup([{ kind: 'vortex', x: 120, y: 200, power, radius }]);
    step(w, 3);
    const speed = average(w, 2, () => swirl(w, 120, 200, radius * DEVICES.vortex.ring, 12));
    expect(speed).toBeGreaterThan(power * 0.65);
    expect(speed).toBeLessThan(power * 1.35);
  });

  it('leaves a faint dye ring', () => {
    const w = setup([{ kind: 'vortex', x: 120, y: 200 }]);
    step(w, 6);
    const peak = maxDye(w);
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThan(0.7);
  });
});

describe('bumper', () => {
  it('registers a circle collider with a kick', () => {
    const w = setup([{ kind: 'bumper', x: 60, y: 150 }]);
    expect(w.colliders.length).toBe(1);
    const c = w.colliders[0]!;
    expect(c).toMatchObject({ active: true, shape: 'circle', x: 60, y: 150 });
    expect(c.r).toBe(DEVICES.bumper.radius);
    expect(c.kick).toBe(DEVICES.bumper.kick);
    expect(w.fluid.solid.some((s) => s !== 0)).toBe(false);
  });

  it('onHit lights it, plays the sound and puffs the plasma away from itself', () => {
    const w = setup([{ kind: 'bumper', x: 60, y: 150, radius: 9 }]);
    const sfx: string[] = [];
    let scored = 0;
    w.events.on('sfx', (e) => sfx.push(e.id));
    w.events.on('scoreChanged', () => scored++);
    const c = w.colliders[0]!;
    expect(c.r).toBe(9);
    const ball = spawnBall(w, 60 + 12, 150, -100, 0)!;
    c.onHit!(w, ball, c);
    const d = deviceAt(w, 0)!;
    expect(d.lit).toBeGreaterThan(0);
    expect(sfx).toEqual(['bumper']);
    expect(scored).toBe(0);
    expect(maxDye(w)).toBeGreaterThan(0.3);
    step(w, 2 * DT);
    expect(w.fluid.sampleU(74, 150)).toBeGreaterThan(15);
    step(w, 0.1 - 2 * DT);
    expect(d.lit).toBeGreaterThan(0);
    step(w, 0.1);
    expect(d.lit).toBeLessThanOrEqual(0);
  });
});

describe('level changes', () => {
  it('rebuilds the list on every levelStarted', () => {
    const w = setup([
      { kind: 'bumper', x: 60, y: 150 },
      { kind: 'vent', x: 120, y: 200 },
    ]);
    const first = w.colliders[0]!;
    expect(deviceCount(w)).toBe(2);
    step(w, 1);
    expect(w.fluid.sampleU(126, 200)).toBeGreaterThan(40);

    load(w, [
      { kind: 'vortex', x: 120, y: 300 },
      { kind: 'bumper', x: 30, y: 100 },
      { kind: 'bumper', x: 200, y: 100 },
    ]);
    expect(deviceCount(w)).toBe(3);
    expect(deviceAt(w, 0)!.kind).toBe('vortex');
    expect(w.colliders.map((c: Collider) => [c.x, c.y, c.active])).toEqual([
      [30, 100, true],
      [200, 100, true],
    ]);
    // The first level's bumper slot now holds the vortex, so its collider is off.
    expect(first.active).toBe(false);
    step(w, 1);
    expect(Math.abs(w.fluid.sampleU(126, 200))).toBeLessThan(5);

    load(w, []);
    expect(deviceCount(w)).toBe(0);
    expect(w.colliders.length).toBe(0);
    w.level = { ...levelWith([]), devices: undefined };
    w.events.emit('levelStarted', { levelIndex: 1 });
    expect(deviceCount(w)).toBe(0);
  });

  it('keeps at most DEVICES.max devices and never doubles a collider', () => {
    const many: DeviceDef[] = [];
    for (let i = 0; i < 20; i++) many.push({ kind: 'bumper', x: 20 + i * 10, y: 100 });
    const w = setup(many);
    expect(deviceCount(w)).toBe(DEVICES.max);
    expect(w.colliders.length).toBe(DEVICES.max);
    // A reload that forgot to clear the colliders must not push them twice.
    w.events.emit('levelStarted', { levelIndex: 0 });
    expect(w.colliders.length).toBe(DEVICES.max);
  });

  it('runs inside the headless game without a DOM', async () => {
    const { createHeadlessGame } = await import('../game');
    const game = createHeadlessGame({ seed: 'dev' });
    for (let i = 0; i < 120; i++) game.step(DT);
    expect(deviceCount(game.world)).toBe(game.world.level?.devices?.length ?? 0);
  });
});
