import { describe, expect, it } from 'vitest';
import { createFluid } from '../../sim/fluid';
import { HEAT, TONE, shadePlasma } from './shade';

function shade(setup: (f: ReturnType<typeof createFluid>) => void): Uint8ClampedArray {
  const f = createFluid();
  setup(f);
  const out = new Uint8ClampedArray(f.w * f.h * 4);
  shadePlasma(f, out);
  return out;
}

describe('plasma tone curve', () => {
  it('rises monotonically from black and never clips flat early', () => {
    expect(TONE[0]).toBe(0);
    for (let i = 1; i < 256; i++) expect(TONE[i]!).toBeGreaterThanOrEqual(TONE[i - 1]!);
    // Soft knee: nominal full dye (index 120) still leaves headroom.
    expect(TONE[120]!).toBeLessThan(230);
    expect(TONE[255]!).toBeGreaterThan(235);
  });

  it('adds heat only to dense dye', () => {
    expect(HEAT[60]).toBe(0);
    expect(HEAT[765]!).toBeGreaterThan(60);
  });
});

describe('shadePlasma', () => {
  it('leaves empty cells black and opaque', () => {
    const out = shade(() => {});
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(0);
    expect(out[2]).toBe(0);
    expect(out[3]).toBe(255);
  });

  it('keeps a thin single-channel dye pure in hue', () => {
    const out = shade((f) => {
      f.r[5] = 0.4;
    });
    expect(out[20]!).toBeGreaterThan(40);
    expect(out[21]).toBe(0);
    expect(out[22]).toBe(0);
  });

  it('bleeds dense dye toward white', () => {
    const out = shade((f) => {
      f.r[5] = 2;
    });
    expect(out[20]!).toBe(255);
    expect(out[21]!).toBeGreaterThan(40);
    expect(out[22]!).toBe(out[21]);
  });

  it('keeps a three-dye mix saturated rather than gray', () => {
    const out = shade((f) => {
      f.r[5] = 0.3;
      f.g[5] = 0.12;
      f.b[5] = 0.3;
    });
    expect(out[20]!).toBeGreaterThan(out[21]! * 4);
    expect(out[22]).toBe(out[20]);
  });

  it('shows no dye in solid cells', () => {
    const out = shade((f) => {
      f.r[7] = 1;
      f.g[7] = 1;
      f.solid[7] = 1;
    });
    expect(out[28]).toBe(0);
    expect(out[29]).toBe(0);
  });

  it('brightens moving dye a little and tolerates bad values', () => {
    const still = shade((f) => {
      f.b[3] = 0.5;
    });
    const moving = shade((f) => {
      f.b[3] = 0.5;
      f.u[3] = 400;
      f.r[4] = NaN;
      f.g[4] = -3;
    });
    expect(moving[14]!).toBeGreaterThan(still[14]!);
    expect(moving[16]).toBe(0);
    expect(moving[17]).toBe(0);
  });
});
