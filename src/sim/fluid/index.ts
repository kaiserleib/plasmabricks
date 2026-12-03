import { FLUID, type FluidTuning } from '../../content/fluid';
import { CELL, GRID_H, GRID_W, type Fluid } from '../types';

/** The solver, with a few extras for tests and the dev page. The game only sees `Fluid`. */
export interface PlasmaFluid extends Fluid {
  /** Largest net flow into or out of any fluid cell, px/s. ~0 means incompressible. */
  maxDivergence(): number;
}

/**
 * Everything the solver owns. The kernels below are plain module functions that
 * pull what they need out of this into locals: closures over these arrays ran
 * ~1.6× slower as soon as a second fluid existed (V8 only bakes closure variables
 * into the machine code for the first instance).
 */
interface State {
  w: number;
  h: number;
  n: number;
  cell: number;
  tuning: FluidTuning;
  u: Float32Array;
  v: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  solid: Uint8Array;
  /** Flow through the left face of each cell, px/s. The right face of c is uf[c + 1]. */
  uf: Float32Array;
  /** Flow through the top face of each cell. The bottom face of c is vf[c + w]. */
  vf: Float32Array;
  /** 1 where the left / top face has fluid on both sides. */
  aL: Float32Array;
  aU: Float32Array;
  /** 1 / number of open faces; 0 for solid or sealed cells. */
  invN: Float32Array;
  /** `u`/`v` as last written by `step`, to find what callers added since. */
  uLast: Float32Array;
  vLast: Float32Array;
  div: Float32Array;
  /** Pressure, offset by one row (index c + w) so all four neighbours always exist. */
  p: Float32Array;
  curl: Float32Array;
  s0: Float32Array;
  s1: Float32Array;
  s2: Float32Array;
  /** Range of the values each trace blended (the MacCormack limiter). */
  lo: Float32Array;
  hi: Float32Array;
  /**
   * Float arguments and results of the kernels (slots below). They travel through
   * this array because a float passed to, or returned from, a function that V8 has
   * not inlined is boxed on the heap, and `step` must not allocate.
   */
  num: Float64Array;
}

/** `follow` result: where the path ended, cell units. */
const PX = 0;
const PY = 1;
/** `midVelocity` result. */
const MU = 2;
const MV = 3;
/** Arguments: a point (cell units) and a vector (a displacement or a velocity). */
const AX = 4;
const AY = 5;
const AU = 6;
const AV = 7;
/** The current step's dt. */
const DT = 8;

/**
 * Traces shorter than this (cells, squared: a quarter cell) go straight; the midpoint
 * rule only earns its cost where the path can curve.
 */
const MIDPOINT_ABOVE = 0.0625;

/**
 * Rebuilds the face masks from `solid` (cheap, and callers may poke `solid`
 * directly), empties solid cells, and makes the incoming `u`/`v` safe to use.
 */
function prepare(S: State): void {
  const { w, h, n, solid, aL, aU, invN, u, v, uLast, vLast, r, g, b } = S;
  const max = S.tuning.maxSpeed;
  for (let gy = 0, c = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++, c++) {
      if (solid[c]) {
        aL[c] = aU[c] = 0;
        u[c] = v[c] = uLast[c] = vLast[c] = r[c] = g[c] = b[c] = 0;
        continue;
      }
      aL[c] = gx > 0 && !solid[c - 1] ? 1 : 0;
      aU[c] = gy > 0 && !solid[c - w] ? 1 : 0;
      // Written so NaN fails the first test and is zeroed instead of spreading.
      const cu = u[c]!;
      if (!(cu >= -max && cu <= max)) u[c] = cu > max ? max : cu < -max ? -max : 0;
      const cv = v[c]!;
      if (!(cv >= -max && cv <= max)) v[c] = cv > max ? max : cv < -max ? -max : 0;
    }
  }
  for (let c = 0; c < n; c++) {
    const open = solid[c] ? 0 : aL[c]! + aL[c + 1]! + aU[c]! + aU[c + w]!;
    invN[c] = open > 0 ? 1 / open : 0;
  }
}

/**
 * Vorticity confinement: pushes along the rim of each eddy to give back some of the
 * spin the advection smears away. Writes to `u`/`v`; `ingest` carries it to the faces.
 */
function confineVorticity(S: State): void {
  const { w, n, cell, solid, aL, aU, u, v, curl } = S;
  // Missing neighbours repeat the centre value (free slip), so walls do not read as shear.
  const inv2h = 1 / (2 * cell);
  for (let c = 0; c < n; c++) {
    if (solid[c]) {
      curl[c] = 0;
      continue;
    }
    const cu = u[c]!;
    const cv = v[c]!;
    const vR = aL[c + 1] ? v[c + 1]! : cv;
    const vL = aL[c] ? v[c - 1]! : cv;
    const uD = aU[c + w] ? u[c + w]! : cu;
    const uU = aU[c] ? u[c - w]! : cu;
    curl[c] = (vR - vL - (uD - uU)) * inv2h;
  }
  const k = S.tuning.vorticity * cell * S.num[DT]!;
  for (let c = 0; c < n; c++) {
    if (solid[c]) continue;
    const cc = curl[c]!;
    const ac = Math.abs(cc);
    const mR = aL[c + 1] ? Math.abs(curl[c + 1]!) : ac;
    const mL = aL[c] ? Math.abs(curl[c - 1]!) : ac;
    const mD = aU[c + w] ? Math.abs(curl[c + w]!) : ac;
    const mU = aU[c] ? Math.abs(curl[c - w]!) : ac;
    const nx = mR - mL;
    const ny = mD - mU;
    const f = (k * cc) / (Math.sqrt(nx * nx + ny * ny) + 1e-5);
    u[c] = u[c]! + f * ny;
    v[c] = v[c]! - f * nx;
  }
}

/** Folds whatever was added to `u`/`v` since the last step into the faces. */
function ingest(S: State): void {
  const { w, n, aL, aU, u, v, uLast, vLast, uf, vf, s0, s1 } = S;
  const max = S.tuning.maxSpeed;
  // s0/s1 = the change per cell (always 0 in solid cells, see `prepare`).
  for (let c = 0; c < n; c++) {
    s0[c] = u[c]! - uLast[c]!;
    s1[c] = v[c]! - vLast[c]!;
  }
  for (let c = 0; c < n; c++) {
    let fu = 0;
    if (aL[c]) {
      fu = uf[c]! + 0.5 * (s0[c - 1]! + s0[c]!);
      if (fu > max) fu = max;
      else if (fu < -max) fu = -max;
    }
    uf[c] = fu;
    let fv = 0;
    if (aU[c]) {
      fv = vf[c]! + 0.5 * (s1[c - w]! + s1[c]!);
      if (fv > max) fv = max;
      else if (fv < -max) fv = -max;
    }
    vf[c] = fv;
  }
}

/**
 * Walks a long path from (AX, AY) by (AU, AV), in cell units, one cell at a time and
 * stops at the first solid, so a fast trace cannot hop over a thin wall. Writes the
 * end point to (PX, PY); returns 0 if it was stopped short.
 */
function follow(solid: Uint8Array, num: Float64Array, w: number, h: number): number {
  let x = num[AX]!;
  let y = num[AY]!;
  const dx = num[AU]!;
  const dy = num[AV]!;
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
  const sx = dx / steps;
  const sy = dy / steps;
  let clean = 1;
  for (let i = 0; i < steps; i++) {
    const nx = x + sx;
    const ny = y + sy;
    let cx = nx | 0;
    let cy = ny | 0;
    if (cx < 0) cx = 0;
    else if (cx > w - 1) cx = w - 1;
    if (cy < 0) cy = 0;
    else if (cy > h - 1) cy = h - 1;
    if (solid[cx + cy * w]) {
      clean = 0;
      break;
    }
    x = nx;
    y = ny;
  }
  num[PX] = x;
  num[PY] = y;
  return clean;
}

/**
 * Velocity at the point (AX, AY), cell units, blended from `u`/`v`, into (MU, MV).
 * Traces follow the flow found halfway along (midpoint rule): a straight shot from
 * the start drifts outward on a curved path, which drains eddies and makes swirling
 * dye vanish. Next to an obstacle it falls back to the start velocity (AU, AV).
 */
function midVelocity(
  u: Float32Array,
  v: Float32Array,
  solid: Uint8Array,
  num: Float64Array,
  w: number,
  h: number,
): void {
  let x = num[AX]! - 0.5;
  let y = num[AY]! - 0.5;
  if (x < 0) x = 0;
  else if (x > w - 1) x = w - 1;
  if (y < 0) y = 0;
  else if (y > h - 1) y = h - 1;
  let i0 = x | 0;
  let j0 = y | 0;
  if (i0 > w - 2) i0 = w - 2;
  if (j0 > h - 2) j0 = h - 2;
  const i = i0 + j0 * w;
  if (solid[i]! + solid[i + 1]! + solid[i + w]! + solid[i + w + 1]! > 0) {
    num[MU] = num[AU]!;
    num[MV] = num[AV]!;
    return;
  }
  const s = x - i0;
  const t = y - j0;
  const a0 = u[i]!;
  const a1 = u[i + w]!;
  const top = a0 + s * (u[i + 1]! - a0);
  const bot = a1 + s * (u[i + w + 1]! - a1);
  num[MU] = top + t * (bot - top);
  const b0 = v[i]!;
  const b1 = v[i + w]!;
  const vtop = b0 + s * (v[i + 1]! - b0);
  const vbot = b1 + s * (v[i + w + 1]! - b1);
  num[MV] = vtop + t * (vbot - vtop);
}

/**
 * For every open left face: follows the flow for one step (`sign` -1 = upstream,
 * +1 = downstream) and writes the blend of `src` found there to `dst`. Across the
 * flow direction a closed face is a real wall and blends in as 0; a whole row of
 * closed faces is an obstacle alongside, which is left out instead so the flow
 * slips along it freely. With `range`, also records the span of the blended values.
 */
function traceU(
  S: State,
  sign: number,
  src: Float32Array,
  dst: Float32Array,
  range: boolean,
): void {
  const { w, h, solid, aL, u, v, uf, vf, lo, hi, num } = S;
  const k = (sign * num[DT]!) / S.cell;
  const hk = 0.5 * k;
  const xMax = w - 0.001;
  const yMax = h - 1;
  for (let gy = 0, c = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++, c++) {
      if (!aL[c]) {
        dst[c] = 0;
        if (range) lo[c] = hi[c] = 0;
        continue;
      }
      const fu = uf[c]!;
      const fv = 0.25 * (vf[c - 1]! + vf[c]! + vf[c - 1 + w]! + vf[c + w]!);
      let dx = fu * k;
      let dy = fv * k;
      if (dx * dx + dy * dy > MIDPOINT_ABOVE) {
        num[AX] = gx + fu * hk;
        num[AY] = gy + 0.5 + fv * hk;
        num[AU] = fu;
        num[AV] = fv;
        midVelocity(u, v, solid, num, w, h);
        dx = num[MU]! * k;
        dy = num[MV]! * k;
      }
      // (x, y) index the grid of left faces: face (gx, gy) sits at (gx, gy + 0.5).
      let x = gx + dx;
      let y = gy + dy;
      let clean = 1;
      if (dx * dx > 1 || dy * dy > 1) {
        num[AX] = gx;
        num[AY] = gy + 0.5;
        num[AU] = dx;
        num[AV] = dy;
        clean = follow(solid, num, w, h);
        x = num[PX]!;
        y = num[PY]! - 0.5;
      }
      if (x < 0) x = 0;
      else if (x > xMax) x = xMax;
      if (y < 0) y = 0;
      else if (y > yMax) y = yMax;
      const i0 = x | 0;
      let j0 = y | 0;
      if (j0 > h - 2) j0 = h - 2;
      const s = x - i0;
      const base = i0 + j0 * w;
      const row0 = aL[base]! + aL[base + 1]!;
      const row1 = aL[base + w]! + aL[base + w + 1]!;
      if (row0 + row1 === 0) {
        // Ended inside an obstacle: keep the face's own value.
        const own = src[c]!;
        dst[c] = own;
        if (range) lo[c] = hi[c] = own;
        continue;
      }
      const wt = row0 === 0 ? 0 : row1 === 0 ? 1 : 1 - (y - j0);
      const q0 = src[base]!;
      const q1 = src[base + 1]!;
      const q2 = src[base + w]!;
      const q3 = src[base + w + 1]!;
      const r0 = q0 + s * (q1 - q0);
      const r1 = q2 + s * (q3 - q2);
      const val = r1 + wt * (r0 - r1);
      dst[c] = val;
      if (range) {
        if (clean === 1 && row0 > 0 && row1 > 0) {
          lo[c] = Math.min(Math.min(q0, q1), Math.min(q2, q3));
          hi[c] = Math.max(Math.max(q0, q1), Math.max(q2, q3));
        } else {
          lo[c] = hi[c] = val;
        }
      }
    }
  }
}

/** `traceU` for the top faces, with rows and columns swapped. */
function traceV(
  S: State,
  sign: number,
  src: Float32Array,
  dst: Float32Array,
  range: boolean,
): void {
  const { w, h, solid, aU, u, v, uf, vf, lo, hi, num } = S;
  const k = (sign * num[DT]!) / S.cell;
  const hk = 0.5 * k;
  const xMax = w - 1;
  const yMax = h - 0.001;
  for (let gy = 0, c = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++, c++) {
      if (!aU[c]) {
        dst[c] = 0;
        if (range) lo[c] = hi[c] = 0;
        continue;
      }
      const fu = 0.25 * (uf[c - w]! + uf[c - w + 1]! + uf[c]! + uf[c + 1]!);
      const fv = vf[c]!;
      let dx = fu * k;
      let dy = fv * k;
      if (dx * dx + dy * dy > MIDPOINT_ABOVE) {
        num[AX] = gx + 0.5 + fu * hk;
        num[AY] = gy + fv * hk;
        num[AU] = fu;
        num[AV] = fv;
        midVelocity(u, v, solid, num, w, h);
        dx = num[MU]! * k;
        dy = num[MV]! * k;
      }
      // (x, y) index the grid of top faces: face (gx, gy) sits at (gx + 0.5, gy).
      let x = gx + dx;
      let y = gy + dy;
      let clean = 1;
      if (dx * dx > 1 || dy * dy > 1) {
        num[AX] = gx + 0.5;
        num[AY] = gy;
        num[AU] = dx;
        num[AV] = dy;
        clean = follow(solid, num, w, h);
        x = num[PX]! - 0.5;
        y = num[PY]!;
      }
      if (x < 0) x = 0;
      else if (x > xMax) x = xMax;
      if (y < 0) y = 0;
      else if (y > yMax) y = yMax;
      let i0 = x | 0;
      if (i0 > w - 2) i0 = w - 2;
      const j0 = y | 0;
      const t = y - j0;
      const base = i0 + j0 * w;
      const col0 = aU[base]! + aU[base + w]!;
      const col1 = aU[base + 1]! + aU[base + w + 1]!;
      if (col0 + col1 === 0) {
        const own = src[c]!;
        dst[c] = own;
        if (range) lo[c] = hi[c] = own;
        continue;
      }
      const ws = col0 === 0 ? 0 : col1 === 0 ? 1 : 1 - (x - i0);
      const q0 = src[base]!;
      const q1 = src[base + 1]!;
      const q2 = src[base + w]!;
      const q3 = src[base + w + 1]!;
      const c0 = q0 + t * (q2 - q0);
      const c1 = q1 + t * (q3 - q1);
      const val = c1 + ws * (c0 - c1);
      dst[c] = val;
      if (range) {
        if (clean === 1 && col0 > 0 && col1 > 0) {
          lo[c] = Math.min(Math.min(q0, q1), Math.min(q2, q3));
          hi[c] = Math.max(Math.max(q0, q1), Math.max(q2, q3));
        } else {
          lo[c] = hi[c] = val;
        }
      }
    }
  }
}

/**
 * MacCormack: `back` holds the advected field carried downstream again. Half the
 * round-trip error is what the first pass smeared away, so add it back, limited to
 * the range of the source values so it cannot ring. Corrects `advected` in place.
 */
function sharpen(S: State, orig: Float32Array, advected: Float32Array, back: Float32Array): void {
  const { n, lo, hi } = S;
  const k = 0.5 * S.tuning.sharpen;
  for (let c = 0; c < n; c++) {
    const val = advected[c]! + k * (orig[c]! - back[c]!);
    advected[c] = Math.min(Math.max(val, lo[c]!), hi[c]!);
  }
}

function advectVelocity(S: State): void {
  const { n, uf, vf, s0, s1, s2 } = S;
  const sharp = S.tuning.sharpen > 0;
  // Both components are traced through the old field, so neither is written until the end.
  traceU(S, -1, uf, s0, sharp);
  if (sharp) {
    traceU(S, 1, s0, s2, false);
    sharpen(S, uf, s0, s2);
  }
  traceV(S, -1, vf, s1, sharp);
  if (sharp) {
    traceV(S, 1, s1, s2, false);
    sharpen(S, vf, s1, s2);
  }
  const damp = Math.exp(-S.tuning.velocityDamping * S.num[DT]!);
  for (let c = 0; c < n; c++) {
    uf[c] = s0[c]! * damp;
    vf[c] = s1[c]! * damp;
  }
}

/**
 * Makes the face flow incompressible: solves for the pressure whose gradient
 * cancels each cell's net inflow (red-black SOR, warm-started from the last step,
 * so a few sweeps go a long way), then subtracts that gradient from the open faces.
 */
function project(S: State): void {
  const { w, h, n, aL, aU, invN, uf, vf, div, p } = S;
  const omega = S.tuning.overRelax;
  const iterations = S.tuning.iterations;
  // The update is p += omega * ((neighbours - div) / open - p); the constant parts are
  // folded into `div` up front, and cells with all four faces open (most of them)
  // skip the mask lookups. This loop is a third of the whole step.
  for (let c = 0; c < n; c++) {
    div[c] = (uf[c + 1]! - uf[c]! + vf[c + w]! - vf[c]!) * invN[c]! * omega;
  }
  const keep = 1 - omega;
  const quarter = 0.25 * omega;
  for (let it = 0; it < iterations; it++) {
    for (let colour = 0; colour < 2; colour++) {
      for (let gy = 0; gy < h; gy++) {
        const row = gy * w;
        for (let gx = (gy + colour) & 1; gx < w; gx += 2) {
          const c = row + gx;
          const o = c + w;
          const share = invN[c]!;
          if (share === 0.25) {
            p[o] = keep * p[o]! + quarter * (p[o - 1]! + p[o + 1]! + p[c]! + p[o + w]!) - div[c]!;
          } else {
            p[o] =
              keep * p[o]! +
              omega *
                share *
                (aL[c]! * p[o - 1]! +
                  aL[c + 1]! * p[o + 1]! +
                  aU[c]! * p[c]! +
                  aU[o]! * p[o + w]!) -
              div[c]!;
          }
        }
      }
    }
  }
  for (let c = 0; c < n; c++) {
    const pc = p[c + w]!;
    if (aL[c]) uf[c] = uf[c]! - (pc - p[c + w - 1]!);
    if (aU[c]) vf[c] = vf[c]! - (pc - p[c]!);
  }
}

/** Rewrites the public cell-centered velocity from the faces. */
function publish(S: State): void {
  const { w, n, solid, uf, vf, u, v, uLast, vLast } = S;
  const max = S.tuning.maxSpeed;
  const max2 = max * max;
  for (let c = 0; c < n; c++) {
    let cu = 0;
    let cv = 0;
    if (!solid[c]) {
      cu = 0.5 * (uf[c]! + uf[c + 1]!);
      cv = 0.5 * (vf[c]! + vf[c + w]!);
      const sp2 = cu * cu + cv * cv;
      if (sp2 > max2) {
        const k = max / Math.sqrt(sp2);
        cu *= k;
        cv *= k;
      }
    }
    u[c] = uLast[c] = cu;
    v[c] = vLast[c] = cv;
  }
}

/**
 * Carries the dye along `u`/`v`. Solid cells are left out of each blend and the
 * rest renormalized, so dye is never pulled out of (or lost into) an obstacle.
 */
function advectDye(S: State): void {
  const { w, h, n, solid, u, v, r, g, b, s0, s1, s2, num } = S;
  const dt = num[DT]!;
  const k = -dt / S.cell;
  const hk = 0.5 * k;
  const xMax = w - 1;
  const yMax = h - 1;
  for (let gy = 0, c = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++, c++) {
      if (solid[c]) {
        s0[c] = s1[c] = s2[c] = 0;
        continue;
      }
      const fu = u[c]!;
      const fv = v[c]!;
      let dx = fu * k;
      let dy = fv * k;
      if (dx * dx + dy * dy > MIDPOINT_ABOVE) {
        num[AX] = gx + 0.5 + fu * hk;
        num[AY] = gy + 0.5 + fv * hk;
        num[AU] = fu;
        num[AV] = fv;
        midVelocity(u, v, solid, num, w, h);
        dx = num[MU]! * k;
        dy = num[MV]! * k;
      }
      let x = gx + dx;
      let y = gy + dy;
      if (dx * dx > 1 || dy * dy > 1) {
        num[AX] = gx + 0.5;
        num[AY] = gy + 0.5;
        num[AU] = dx;
        num[AV] = dy;
        follow(solid, num, w, h);
        x = num[PX]! - 0.5;
        y = num[PY]! - 0.5;
      }
      if (x < 0) x = 0;
      else if (x > xMax) x = xMax;
      if (y < 0) y = 0;
      else if (y > yMax) y = yMax;
      let i0 = x | 0;
      let j0 = y | 0;
      if (i0 > w - 2) i0 = w - 2;
      if (j0 > h - 2) j0 = h - 2;
      const s = x - i0;
      const t = y - j0;
      const i = i0 + j0 * w;
      let w00 = (1 - s) * (1 - t);
      let w10 = s * (1 - t);
      let w01 = (1 - s) * t;
      let w11 = s * t;
      if (solid[i]! + solid[i + 1]! + solid[i + w]! + solid[i + w + 1]! > 0) {
        if (solid[i]) w00 = 0;
        if (solid[i + 1]) w10 = 0;
        if (solid[i + w]) w01 = 0;
        if (solid[i + w + 1]) w11 = 0;
        const sum = w00 + w10 + w01 + w11;
        if (sum < 1e-4) {
          // Ended deep inside an obstacle: the cell keeps its own dye.
          s0[c] = r[c]!;
          s1[c] = g[c]!;
          s2[c] = b[c]!;
          continue;
        }
        const inv = 1 / sum;
        w00 *= inv;
        w10 *= inv;
        w01 *= inv;
        w11 *= inv;
      }
      s0[c] = w00 * r[i]! + w10 * r[i + 1]! + w01 * r[i + w]! + w11 * r[i + w + 1]!;
      s1[c] = w00 * g[i]! + w10 * g[i + 1]! + w01 * g[i + w]! + w11 * g[i + w + 1]!;
      s2[c] = w00 * b[i]! + w10 * b[i + 1]! + w01 * b[i + w]! + w11 * b[i + w + 1]!;
    }
  }
  const fade = Math.exp(-S.tuning.dyeFade * dt);
  const max = S.tuning.maxDye;
  for (let c = 0; c < n; c++) {
    const cr = s0[c]! * fade;
    const cg = s1[c]! * fade;
    const cb = s2[c]! * fade;
    // The comparisons are written so NaN also falls through to 0.
    r[c] = cr > max ? max : cr > 0 ? cr : 0;
    g[c] = cg > max ? max : cg > 0 ? cg : 0;
    b[c] = cb > max ? max : cb > 0 ? cb : 0;
  }
}

/** Bilinear sample of a cell-centered field at a playfield point; 0 outside or in solids. */
function sample(S: State, a: Float32Array, x: number, y: number): number {
  const { w, h, cell, solid } = S;
  if (!(x >= 0 && x < w * cell && y >= 0 && y < h * cell)) return 0;
  if (solid[((x / cell) | 0) + ((y / cell) | 0) * w]) return 0;
  let fx = x / cell - 0.5;
  let fy = y / cell - 0.5;
  if (fx < 0) fx = 0;
  else if (fx > w - 1) fx = w - 1;
  if (fy < 0) fy = 0;
  else if (fy > h - 1) fy = h - 1;
  let i0 = fx | 0;
  let j0 = fy | 0;
  if (i0 > w - 2) i0 = w - 2;
  if (j0 > h - 2) j0 = h - 2;
  const s = fx - i0;
  const t = fy - j0;
  const i = i0 + j0 * w;
  // Solid corners drop out and the rest renormalize: flow along a brick face
  // (free slip) reads at full strength right up to the face.
  const w00 = solid[i] ? 0 : (1 - s) * (1 - t);
  const w10 = solid[i + 1] ? 0 : s * (1 - t);
  const w01 = solid[i + w] ? 0 : (1 - s) * t;
  const w11 = solid[i + w + 1] ? 0 : s * t;
  const sum = w00 + w10 + w01 + w11;
  if (sum < 1e-6) return 0;
  return (w00 * a[i]! + w10 * a[i + 1]! + w01 * a[i + w]! + w11 * a[i + w + 1]!) / sum;
}

/**
 * Adds `a0`, `a1`, `a2`, scaled by a smooth falloff that reaches 0 at `radius`, to
 * up to three cell-centered fields around a playfield point, skipping solid cells.
 */
function splat(
  S: State,
  f0: Float32Array,
  f1: Float32Array,
  f2: Float32Array | null,
  x: number,
  y: number,
  a0: number,
  a1: number,
  a2: number,
  radius: number,
): void {
  const { w, h, cell, solid } = S;
  // At least one cell wide, so a tiny radius still lands somewhere.
  const rad = radius > cell ? radius : cell;
  const x0 = Math.max(0, Math.floor((x - rad) / cell));
  const y0 = Math.max(0, Math.floor((y - rad) / cell));
  const x1 = Math.min(w - 1, Math.floor((x + rad) / cell));
  const y1 = Math.min(h - 1, Math.floor((y + rad) / cell));
  const inv = 1 / (rad * rad);
  for (let gy = y0; gy <= y1; gy++) {
    const dy = (gy + 0.5) * cell - y;
    for (let gx = x0; gx <= x1; gx++) {
      const c = gx + gy * w;
      if (solid[c]) continue;
      const dx = (gx + 0.5) * cell - x;
      const q = 1 - (dx * dx + dy * dy) * inv;
      if (q <= 0) continue;
      const k = q * q;
      f0[c] = f0[c]! + a0 * k;
      f1[c] = f1[c]! + a1 * k;
      if (f2) f2[c] = f2[c]! + a2 * k;
    }
  }
}

/**
 * The plasma: Stam-style stable fluids.
 *
 * The public `u`/`v` arrays are cell-centered, as the contract says, but the solver's
 * own state is the flow through cell *faces* (a staggered grid). A face next to a
 * solid cell or the field edge is closed and always carries zero, so nothing leaks
 * through a wall, what enters a gap leaves it, and the pressure solve is exact.
 *
 * `u`/`v` double as the input: whatever was added to them since the last step
 * (`addForce`, or anyone writing the arrays) is folded into the faces at the start
 * of `step`, and they are rewritten from the faces at the end.
 *
 * Per step: vorticity confinement → fold in forces → advect velocity (midpoint
 * semi-Lagrangian plus an optional MacCormack correction) → damp → project →
 * advect dye → fade. Everything is preallocated; `step` allocates nothing.
 */
export function createFluid(tuning: FluidTuning = FLUID): PlasmaFluid {
  const w = GRID_W;
  const h = GRID_H;
  const n = w * h;
  // Padded so [c + 1], [c + w] and [c + w + 1] exist for every cell; the padding stays 0.
  const np = n + w + 1;
  const S: State = {
    w,
    h,
    n,
    cell: CELL,
    tuning,
    u: new Float32Array(n),
    v: new Float32Array(n),
    r: new Float32Array(n),
    g: new Float32Array(n),
    b: new Float32Array(n),
    solid: new Uint8Array(n),
    uf: new Float32Array(np),
    vf: new Float32Array(np),
    aL: new Float32Array(np),
    aU: new Float32Array(np),
    invN: new Float32Array(n),
    uLast: new Float32Array(n),
    vLast: new Float32Array(n),
    div: new Float32Array(n),
    p: new Float32Array(n + 2 * w),
    curl: new Float32Array(n),
    s0: new Float32Array(np),
    s1: new Float32Array(np),
    s2: new Float32Array(np),
    lo: new Float32Array(n),
    hi: new Float32Array(n),
    num: new Float64Array(9),
  };
  const { u, v, r, g, b, solid, uf, vf, uLast, vLast, p, num } = S;

  return {
    w,
    h,
    cell: CELL,
    u,
    v,
    r,
    g,
    b,
    solid,
    addForce(x, y, fx, fy, radius) {
      splat(S, u, v, null, x, y, fx, fy, 0, radius);
    },
    addDye(x, y, dr, dg, db, radius) {
      splat(S, r, g, b, x, y, dr, dg, db, radius);
    },
    sampleU: (x, y) => sample(S, u, x, y),
    sampleV: (x, y) => sample(S, v, x, y),
    setSolidRect(x, y, rw, rh, s) {
      const x0 = Math.max(0, Math.floor(x / CELL));
      const y0 = Math.max(0, Math.floor(y / CELL));
      const x1 = Math.min(w, Math.ceil((x + rw) / CELL));
      const y1 = Math.min(h, Math.ceil((y + rh) / CELL));
      const next = s ? 1 : 0;
      for (let gy = y0; gy < y1; gy++) {
        for (let gx = x0; gx < x1; gx++) {
          const c = gx + gy * w;
          if (solid[c] === next) continue;
          solid[c] = next;
          // A freed cell starts empty; a newly solid one drops what it held. The
          // faces around it are closed (or reopened at zero) by the next step.
          u[c] = v[c] = uLast[c] = vLast[c] = r[c] = g[c] = b[c] = 0;
          p[c + w] = 0;
        }
      }
    },
    clear() {
      u.fill(0);
      v.fill(0);
      uLast.fill(0);
      vLast.fill(0);
      uf.fill(0);
      vf.fill(0);
      r.fill(0);
      g.fill(0);
      b.fill(0);
      p.fill(0);
    },
    clearSolids() {
      solid.fill(0);
    },
    step(dt) {
      if (!(dt > 0)) return;
      // The game ticks at a fixed 1/60; the cap only guards against a caller's hitch.
      num[DT] = dt < 0.05 ? dt : 0.05;
      prepare(S);
      if (tuning.vorticity > 0) confineVorticity(S);
      ingest(S);
      advectVelocity(S);
      project(S);
      publish(S);
      advectDye(S);
    },
    maxDivergence() {
      let worst = 0;
      for (let c = 0; c < n; c++) {
        if (solid[c]) continue;
        const d = Math.abs(uf[c + 1]! - uf[c]! + vf[c + w]! - vf[c]!);
        if (d > worst) worst = d;
      }
      return worst;
    },
  };
}
