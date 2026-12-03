import { CELL, GRID_H, GRID_W, type Fluid } from '../types';

/**
 * Placeholder until T02: holds the arrays and the solid mask, but nothing flows.
 * Lets every other module compile and run against the Fluid contract.
 */
export function createFluid(): Fluid {
  const n = GRID_W * GRID_H;
  const u = new Float32Array(n);
  const v = new Float32Array(n);
  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);
  const solid = new Uint8Array(n);
  return {
    w: GRID_W,
    h: GRID_H,
    cell: CELL,
    u,
    v,
    r,
    g,
    b,
    solid,
    addForce() {},
    addDye() {},
    sampleU: () => 0,
    sampleV: () => 0,
    setSolidRect(x, y, w, h, s) {
      const x0 = Math.max(0, Math.floor(x / CELL));
      const y0 = Math.max(0, Math.floor(y / CELL));
      const x1 = Math.min(GRID_W, Math.ceil((x + w) / CELL));
      const y1 = Math.min(GRID_H, Math.ceil((y + h) / CELL));
      for (let gy = y0; gy < y1; gy++)
        for (let gx = x0; gx < x1; gx++) solid[gx + gy * GRID_W] = s ? 1 : 0;
    },
    clear() {
      u.fill(0);
      v.fill(0);
      r.fill(0);
      g.fill(0);
      b.fill(0);
    },
    clearSolids() {
      solid.fill(0);
    },
    step() {},
  };
}
