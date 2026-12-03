import { PerformanceObserver } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { FLUID } from '../../content/fluid';
import { createRng } from '../../engine/rng';
import { CELL, GRID_H, GRID_W, WORLD_H, WORLD_W } from '../types';
import { createFluid, type PlasmaFluid } from './index';

const DT = 1 / 60;

function run(f: PlasmaFluid, steps: number, each?: (i: number) => void): void {
  for (let i = 0; i < steps; i++) {
    each?.(i);
    f.step(DT);
  }
}

function topSpeed(f: PlasmaFluid, y0 = 0, y1 = WORLD_H): number {
  let top = 0;
  for (let gy = Math.floor(y0 / CELL); gy < Math.ceil(y1 / CELL); gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      const i = gx + gy * GRID_W;
      top = Math.max(top, Math.hypot(f.u[i]!, f.v[i]!));
    }
  }
  return top;
}

const sum = (a: Float32Array): number => a.reduce((s, x) => s + x, 0);

/** A nozzle like the paddle's: a row of pushes straight up from near the bottom. */
function jet(f: PlasmaFluid, x = WORLD_W / 2, y = 360, accel = 3000): void {
  for (let dx = -15; dx <= 15; dx += 6) f.addForce(x + dx, y, 0, -accel * DT, 10);
}

/** A solid shelf across the whole field at y 200..212, optionally with a slot in it. */
function shelf(f: PlasmaFluid, gapX = -1, gapW = 0): void {
  f.setSolidRect(0, 200, WORLD_W, 12, true);
  if (gapW > 0) f.setSolidRect(gapX, 200, gapW, 12, false);
}

function expectFinite(f: PlasmaFluid): void {
  for (const a of [f.u, f.v, f.r, f.g, f.b]) {
    for (let i = 0; i < a.length; i++) {
      if (!Number.isFinite(a[i])) throw new Error(`non-finite value at ${i}`);
    }
  }
}

describe('fluid: contract', () => {
  it('has the grid the contract promises', () => {
    const f = createFluid();
    expect([f.w, f.h, f.cell]).toEqual([GRID_W, GRID_H, CELL]);
    for (const a of [f.u, f.v, f.r, f.g, f.b]) {
      expect(a).toBeInstanceOf(Float32Array);
      expect(a.length).toBe(GRID_W * GRID_H);
    }
    expect(f.solid).toBeInstanceOf(Uint8Array);
    expect(f.solid.length).toBe(GRID_W * GRID_H);
  });

  it('marks exactly the cells under a rect, and frees them again', () => {
    const f = createFluid();
    f.setSolidRect(20, 28, 20, 12, true);
    expect(sum(f.solid as unknown as Float32Array)).toBe(15);
    expect(f.solid[5 + 7 * GRID_W]).toBe(1);
    expect(f.solid[9 + 9 * GRID_W]).toBe(1);
    expect(f.solid[4 + 7 * GRID_W]).toBe(0);
    expect(f.solid[10 + 9 * GRID_W]).toBe(0);
    expect(f.solid[5 + 10 * GRID_W]).toBe(0);
    f.setSolidRect(20, 28, 20, 12, false);
    expect(sum(f.solid as unknown as Float32Array)).toBe(0);
    // Rects hanging off the field are clipped, not wrapped.
    f.setSolidRect(-10, -10, 14, 14, true);
    expect(sum(f.solid as unknown as Float32Array)).toBe(1);
  });

  it('clear zeroes flow and dye but keeps obstacles; clearSolids removes them', () => {
    const f = createFluid();
    shelf(f);
    run(f, 30, () => {
      jet(f);
      f.addDye(120, 350, 1, 1, 1, 20);
    });
    f.clear();
    expect(topSpeed(f)).toBe(0);
    expect(sum(f.r) + sum(f.g) + sum(f.b)).toBe(0);
    expect(f.solid[50 * GRID_W]).toBe(1);
    run(f, 5);
    expect(topSpeed(f)).toBe(0);
    f.clearSolids();
    expect(sum(f.solid as unknown as Float32Array)).toBe(0);
  });

  it('samples bilinearly between cell centres; 0 outside and in solids', () => {
    const f = createFluid();
    const c = 10 + 20 * GRID_W;
    f.u[c] = 10;
    f.u[c + 1] = 20;
    f.u[c + GRID_W] = 30;
    f.u[c + GRID_W + 1] = 40;
    f.v[c] = -8;
    const cx = 10.5 * CELL;
    const cy = 20.5 * CELL;
    expect(f.sampleU(cx, cy)).toBeCloseTo(10);
    expect(f.sampleU(cx + CELL, cy)).toBeCloseTo(20);
    expect(f.sampleU(cx + CELL / 2, cy)).toBeCloseTo(15);
    expect(f.sampleU(cx, cy + CELL / 2)).toBeCloseTo(20);
    expect(f.sampleU(cx + CELL / 2, cy + CELL / 2)).toBeCloseTo(25);
    expect(f.sampleU(cx + CELL / 4, cy)).toBeCloseTo(12.5);
    expect(f.sampleV(cx, cy)).toBeCloseTo(-8);
    expect(f.sampleV(cx - CELL / 2, cy)).toBeCloseTo(-4);

    for (const [x, y] of [
      [-1, 50],
      [WORLD_W, 50],
      [50, -0.01],
      [50, WORLD_H],
      [NaN, 50],
    ] as const) {
      expect(f.sampleU(x, y)).toBe(0);
      expect(f.sampleV(x, y)).toBe(0);
    }

    f.setSolidRect(11 * CELL, 20 * CELL, CELL, CELL, true);
    expect(f.sampleU(cx + CELL, cy)).toBe(0);
    // Right up to the obstacle's face the neighbour still reads at full strength.
    f.u[c] = 10;
    expect(f.sampleU(cx + CELL / 2 - 0.01, cy)).toBeCloseTo(10);
  });

  it('adds force and dye with a smooth falloff that ends at the radius', () => {
    const f = createFluid();
    f.addForce(102, 202, 50, -30, 20);
    f.addDye(102, 202, 1, 0.5, 0.25, 20);
    const at = (x: number, y: number): number =>
      Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W;
    expect(f.u[at(102, 202)]).toBeCloseTo(50);
    expect(f.v[at(102, 202)]).toBeCloseTo(-30);
    expect(f.g[at(102, 202)]).toBeCloseTo(0.5);
    const mid = f.u[at(110, 202)]!;
    const far = f.u[at(118, 202)]!;
    expect(mid).toBeLessThan(50);
    expect(mid).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    expect(f.u[at(126, 202)]).toBe(0);
    expect(f.r[at(102, 226)]).toBe(0);
    // Off-field and tiny-radius splats are fine.
    f.addForce(-500, -500, 1, 1, 10);
    f.addForce(50, 50, 7, 0, 0);
    expect(f.u[at(50, 50)]).toBeGreaterThan(0);
  });

  it('skips solid cells when adding force and dye', () => {
    const f = createFluid();
    f.setSolidRect(100, 200, 20, 12, true);
    f.addForce(110, 206, 100, 100, 30);
    f.addDye(110, 206, 1, 1, 1, 30);
    for (let i = 0; i < f.solid.length; i++) {
      if (f.solid[i]) expect(f.u[i]! + f.v[i]! + f.r[i]!).toBe(0);
    }
    expect(f.r[24 + 51 * GRID_W]).toBeGreaterThan(0);
  });
});

describe('fluid: flow', () => {
  it('a push creates flow that spreads, then dies away', () => {
    const f = createFluid();
    f.addForce(120, 200, 0, -300, 16);
    expect(f.sampleV(120, 150)).toBe(0);
    f.step(DT);
    const start = topSpeed(f);
    expect(start).toBeGreaterThan(100);
    // Incompressible: fluid well outside the push is already moving out of the way...
    expect(f.sampleV(120, 150)).toBeLessThan(-1);
    // ...and returning down the sides.
    expect(f.sampleV(80, 200)).toBeGreaterThan(1);
    expect(f.sampleV(160, 200)).toBeGreaterThan(1);
    run(f, 60);
    const later = topSpeed(f);
    expect(later).toBeLessThan(start * 0.8);
    expect(later).toBeGreaterThan(1);
    // Currents are meant to outlive the push by many seconds.
    run(f, 600);
    expect(topSpeed(f)).toBeGreaterThan(start * 0.01);
    run(f, 3600);
    expect(topSpeed(f)).toBeLessThan(start * 0.03);
  });

  it('a steady jet carries fluid up the field', () => {
    const f = createFluid();
    run(f, 180, () => jet(f));
    expect(f.sampleV(120, 350)).toBeLessThan(-100);
    expect(f.sampleV(120, 250)).toBeLessThan(-50);
    // What goes up the middle comes back down the edges.
    expect(f.sampleV(10, 300)).toBeGreaterThan(5);
    expect(f.sampleV(230, 300)).toBeGreaterThan(5);
  });

  it('stays incompressible', () => {
    const f = createFluid();
    const rng = createRng('div');
    f.setSolidRect(60, 100, 40, 24, true);
    run(f, 120, () => {
      f.addForce(
        rng.range(0, WORLD_W),
        rng.range(0, WORLD_H),
        rng.range(-200, 200),
        rng.range(-200, 200),
        rng.range(8, 30),
      );
    });
    // Straight after a fresh shove the solver is a few sweeps short of exact...
    const top = topSpeed(f);
    expect(top).toBeGreaterThan(50);
    expect(f.maxDivergence()).toBeLessThan(top * 0.05);
    // ...and it closes the rest within a few steps.
    run(f, 10);
    expect(f.maxDivergence()).toBeLessThan(topSpeed(f) * 0.02);
  });

  it('one step removes nearly all the divergence of a raw push, even from a cold start', () => {
    const f = createFluid();
    f.addForce(120, 200, 400, 0, 20);
    f.step(DT);
    expect(f.maxDivergence()).toBeLessThan(topSpeed(f) * 0.05);
  });

  it('honours velocity written straight into u/v', () => {
    const f = createFluid();
    for (let gy = 40; gy < 60; gy++) for (let gx = 25; gx < 35; gx++) f.v[gx + gy * GRID_W] = -200;
    f.step(DT);
    expect(f.sampleV(120, 200)).toBeLessThan(-80);
    run(f, 30);
    expect(f.sampleV(120, 150)).toBeLessThan(-5);
  });

  it('clamps runaway speed and dye', () => {
    const f = createFluid();
    run(f, 20, () => {
      f.addForce(120, 200, 1e6, -1e6, 30);
      f.addDye(120, 200, 100, 100, 100, 30);
    });
    expect(topSpeed(f)).toBeLessThanOrEqual(FLUID.maxSpeed * 1.0001);
    expect(Math.max(...f.r, ...f.g, ...f.b)).toBeLessThanOrEqual(FLUID.maxDye);
    f.addForce(120, 200, NaN, Infinity, 30);
    f.addDye(100, 100, NaN, 1, 1, 10);
    run(f, 5);
    expectFinite(f);
  });
});

describe('fluid: dye', () => {
  it('moves with the flow', () => {
    const f = createFluid();
    f.addDye(120, 340, 1, 0, 0, 12);
    expect(f.r[30 + 70 * GRID_W]).toBe(0);
    run(f, 120, () => jet(f));
    // Carried well up the field from where it was dropped.
    let high = 0;
    for (let gy = 0; gy < 75; gy++)
      for (let gx = 0; gx < GRID_W; gx++) high += f.r[gx + gy * GRID_W]!;
    expect(high).toBeGreaterThan(sum(f.r) * 0.5);
  });

  it('is conserved while it is stirred, up to the fade', () => {
    const stir = (f: PlasmaFluid): void => {
      f.addDye(120, 200, 1, 0.5, 0.25, 40);
      f.addDye(60, 300, 0.2, 1, 0, 25);
      run(f, 60, (i) => {
        const a = i * 0.1;
        f.addForce(
          120 + Math.cos(a) * 40,
          220 + Math.sin(a) * 40,
          -Math.sin(a) * 40,
          Math.cos(a) * 40,
          24,
        );
      });
    };
    const still = createFluid({ ...FLUID, dyeFade: 0 });
    const r0 =
      (still.addDye(120, 200, 1, 0.5, 0.25, 40),
      still.addDye(60, 300, 0.2, 1, 0, 25),
      sum(still.r));
    still.clear();
    stir(still);
    expect(topSpeed(still)).toBeGreaterThan(40);
    expect(sum(still.r) / r0).toBeGreaterThan(0.92);
    expect(sum(still.r) / r0).toBeLessThan(1.08);

    const fading = createFluid();
    stir(fading);
    const expected = r0 * Math.exp(-FLUID.dyeFade * 1);
    expect(sum(fading.r) / expected).toBeGreaterThan(0.92);
    expect(sum(fading.r) / expected).toBeLessThan(1.08);
  });

  it('fades away when left alone', () => {
    const f = createFluid();
    f.addDye(120, 200, 1, 1, 1, 30);
    const start = sum(f.g);
    run(f, 60);
    expect(sum(f.g) / start).toBeCloseTo(Math.exp(-FLUID.dyeFade), 2);
    run(f, 60 * 70);
    expect(sum(f.g) / start).toBeLessThan(0.001);
  });
});

describe('fluid: obstacles', () => {
  it('a solid shelf blocks the flow completely', () => {
    const f = createFluid();
    shelf(f);
    run(f, 240, () => {
      jet(f);
      f.addDye(120, 350, 0.5, 0.5, 0.5, 20);
    });
    expect(topSpeed(f, 220, WORLD_H)).toBeGreaterThan(100);
    expect(topSpeed(f, 0, 200)).toBe(0);
    let dyeAbove = 0;
    for (let i = 0; i < 53 * GRID_W; i++) dyeAbove += f.r[i]!;
    expect(dyeAbove).toBe(0);
    for (let i = 0; i < f.solid.length; i++) {
      if (f.solid[i]) expect(Math.abs(f.u[i]!) + Math.abs(f.v[i]!) + f.r[i]!).toBe(0);
    }
  });

  it('even a one-cell wall holds against the fastest flow', () => {
    const f = createFluid();
    f.setSolidRect(0, 200, WORLD_W, CELL, true);
    run(f, 120, () => {
      for (let x = 20; x < WORLD_W; x += 20) f.addForce(x, 230, 0, -900, 20);
      f.addDye(120, 240, 1, 1, 1, 30);
    });
    expect(topSpeed(f, 204, WORLD_H)).toBeGreaterThan(200);
    expect(topSpeed(f, 0, 200)).toBe(0);
    let dyeAbove = 0;
    for (let i = 0; i < 50 * GRID_W; i++) dyeAbove += f.g[i]!;
    expect(dyeAbove).toBe(0);
  });

  it('flow squeezes through a gap in the shelf', () => {
    const f = createFluid();
    shelf(f, 100, 40);
    run(f, 240, () => {
      jet(f);
      f.addDye(120, 350, 0.5, 0.5, 0.5, 20);
    });
    // Inside the slot (row 51 is the middle of the shelf) plasma streams up...
    let up = 0;
    let net = 0;
    let gross = 0;
    for (let gx = 0; gx < GRID_W; gx++) {
      const v = f.v[gx + 51 * GRID_W]!;
      up = Math.min(up, v);
      net += v;
      gross += Math.abs(v);
      // ...and the slot is the only way through.
      if (gx < 25 || gx >= 35) expect(v).toBe(0);
    }
    expect(up).toBeLessThan(-20);
    // The space above is closed, so what rises through the slot comes back down it
    // (loosely: pressure across a bottleneck takes the solver many steps to settle).
    expect(Math.abs(net)).toBeLessThan(gross * 0.2);
    // Above the shelf the plume spreads and dye arrives.
    expect(topSpeed(f, 0, 200)).toBeGreaterThan(5);
    let dyeAbove = 0;
    for (let i = 0; i < 50 * GRID_W; i++) dyeAbove += f.r[i]!;
    expect(dyeAbove).toBeGreaterThan(0.5);
  });

  it('a jet splits around a brick in its path', () => {
    const f = createFluid();
    f.setSolidRect(110, 280, 20, 12, true);
    run(f, 180, () => jet(f));
    // Stalled right under the brick, thrown sideways along its bottom face, then up past its ends.
    expect(Math.abs(f.sampleV(120, 294))).toBeLessThan(Math.abs(f.sampleV(120, 330)) * 0.5);
    expect(f.sampleU(106, 296)).toBeLessThan(-10);
    expect(f.sampleU(134, 296)).toBeGreaterThan(10);
    expect(f.sampleV(94, 286)).toBeLessThan(-20);
    expect(f.sampleV(146, 286)).toBeLessThan(-20);
    expect(f.sampleV(120, 286)).toBe(0);
  });

  it('breaking a brick opens the channel; the freed cells start empty', () => {
    const f = createFluid();
    shelf(f);
    run(f, 120, () => {
      jet(f);
      f.addDye(120, 350, 0.5, 0.5, 0.5, 20);
    });
    f.setSolidRect(110, 200, 20, 12, false);
    for (let gy = 50; gy < 53; gy++) {
      for (let gx = 28; gx < 32; gx++) {
        const i = gx + gy * GRID_W;
        expect(f.solid[i]).toBe(0);
        expect(Math.abs(f.u[i]!) + Math.abs(f.v[i]!) + f.r[i]!).toBe(0);
      }
    }
    expect(topSpeed(f, 0, 200)).toBe(0);
    run(f, 180, () => jet(f));
    expect(topSpeed(f, 200, 212)).toBeGreaterThan(20);
    expect(topSpeed(f, 0, 200)).toBeGreaterThan(3);
  });

  it('keeps the obstacle rules when solid[] is written directly', () => {
    const f = createFluid();
    f.addDye(120, 350, 1, 1, 1, 20);
    for (let gx = 0; gx < GRID_W; gx++) f.solid[gx + 80 * GRID_W] = 1;
    run(f, 240, () => jet(f));
    expect(topSpeed(f, 324, WORLD_H)).toBeGreaterThan(100);
    expect(topSpeed(f, 0, 320)).toBe(0);
    let dyeAbove = 0;
    for (let i = 0; i < 80 * GRID_W; i++) dyeAbove += f.r[i]!;
    expect(dyeAbove).toBe(0);
    for (let gx = 0; gx < GRID_W; gx++) {
      expect(f.u[gx + 80 * GRID_W]).toBe(0);
      expect(f.v[gx + 80 * GRID_W]).toBe(0);
    }
  });
});

describe('fluid: robustness', () => {
  /** A busy level: bricks appearing and breaking, forces and dye everywhere. */
  function chaos(f: PlasmaFluid, seed: string, steps: number): void {
    const rng = createRng(seed);
    run(f, steps, (i) => {
      for (let k = 0; k < 3; k++) {
        f.addForce(
          rng.range(-20, WORLD_W + 20),
          rng.range(-20, WORLD_H + 20),
          rng.range(-900, 900),
          rng.range(-900, 900),
          rng.range(0, 40),
        );
        f.addDye(
          rng.range(0, WORLD_W),
          rng.range(0, WORLD_H),
          rng.next() * 2,
          rng.next() * 2,
          rng.next() * 2,
          rng.range(4, 30),
        );
      }
      if (i % 7 === 0) {
        f.setSolidRect(rng.int(0, 11) * 20, 28 + rng.int(0, 17) * 12, 20, 12, rng.chance(0.6));
      }
    });
  }

  it('stays finite and bounded through 600 steps of random forcing', () => {
    const f = createFluid();
    chaos(f, 'chaos', 600);
    expectFinite(f);
    expect(topSpeed(f)).toBeLessThanOrEqual(FLUID.maxSpeed * 1.0001);
    expect(Math.max(...f.r, ...f.g, ...f.b)).toBeLessThanOrEqual(FLUID.maxDye);
    expect(Math.min(...f.r, ...f.g, ...f.b)).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < f.solid.length; i++) {
      if (f.solid[i])
        expect(Math.abs(f.u[i]!) + Math.abs(f.v[i]!) + f.r[i]! + f.g[i]! + f.b[i]!).toBe(0);
    }
    // And it settles afterwards rather than feeding on itself.
    run(f, 3600);
    expect(topSpeed(f)).toBeLessThan(5);
  });

  it('is deterministic', () => {
    const a = createFluid();
    const b = createFluid();
    chaos(a, 'same', 200);
    chaos(b, 'same', 200);
    expect(a.u).toEqual(b.u);
    expect(a.v).toEqual(b.v);
    expect(a.r).toEqual(b.r);
    expect(a.g).toEqual(b.g);
    expect(a.b).toEqual(b.b);
    expect(a.solid).toEqual(b.solid);
    // clear() really is a fresh start: the same inputs replay exactly.
    const c = createFluid();
    chaos(c, 'other', 50);
    c.clear();
    c.clearSolids();
    chaos(c, 'same', 200);
    expect(c.u).toEqual(a.u);
    expect(c.r).toEqual(a.r);
  });

  it('ignores a zero or negative dt', () => {
    const f = createFluid();
    f.addForce(120, 200, 50, 50, 20);
    const before = Float32Array.from(f.u);
    f.step(0);
    f.step(-1);
    f.step(NaN);
    expect(f.u).toEqual(before);
  });
});

describe('fluid: cost', () => {
  function busy(f: PlasmaFluid): (i: number) => void {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 12; col++) {
        if ((row + col) % 3) f.setSolidRect(col * 20, 28 + row * 12, 20, 12, true);
      }
    }
    return (i) => {
      const px = 120 + Math.sin(i * 0.02) * 80;
      jet(f, px, 366);
      f.addDye(px, 366, 0.1, 0.2, 0.3, 12);
      f.step(DT);
    };
  }

  it('step() fits the budget (logged; the assert is loose for slow CI)', () => {
    const f = createFluid();
    const tick = busy(f);
    for (let i = 0; i < 400; i++) tick(i);
    const n = 1500;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) tick(i);
    const ms = (performance.now() - t0) / n;
    console.log(`fluid.step: ${ms.toFixed(3)} ms average (jet over bricks, incl. addForce/addDye)`);
    expect(ms).toBeLessThan(4);
  });

  it('step() does not allocate', async () => {
    // No allocation means no garbage: count collections across a long run. A single
    // boxed float per cell per step would trigger hundreds of them here.
    const f = createFluid();
    const tick = busy(f);
    for (let i = 0; i < 300; i++) tick(i);
    let collections = 0;
    const obs = new PerformanceObserver((list) => {
      collections += list.getEntries().length;
    });
    obs.observe({ entryTypes: ['gc'] });
    for (let i = 0; i < 3000; i++) tick(i);
    await new Promise((resolve) => setTimeout(resolve, 20));
    obs.disconnect();
    console.log(`fluid.step: ${collections} GC runs in 3000 steps`);
    expect(collections).toBeLessThan(5);
  });
});
