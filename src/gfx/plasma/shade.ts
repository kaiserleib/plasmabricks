import type { Fluid } from '../../sim/types';

/** LUT steps per unit of dye. 256 entries cover dye 0..2.1, so overshoot still has headroom. */
export const DYE_SCALE = 120;

/** Speed (px/s) at which the velocity shimmer reaches its full boost. */
const SHIMMER_SPEED = 260;
const SHIMMER_MAX = 0.3;
const SHIMMER_K = SHIMMER_MAX / (SHIMMER_SPEED * SHIMMER_SPEED);

/** Share of the gray (min-channel) component removed before the tone curve. */
const VIVID = 0.6;

/** Channel tone curve: soft knee, so dense dye approaches full instead of clipping flat. */
export const TONE = new Uint8Array(256);
/**
 * White added to all three channels, indexed by the sum of the three channel
 * indices: nothing until the total dye passes ~0.85, then a rising bleed that
 * turns dense cores white-hot whatever their hue.
 */
export const HEAT = new Uint8Array(766);

for (let i = 0; i < 256; i++) {
  const x = i / DYE_SCALE;
  // The mild gamma keeps thin wisps dark so they don't fog the background.
  TONE[i] = Math.round(255 * Math.pow(1 - Math.exp(-1.7 * x), 1.25));
}
for (let i = 0; i < 766; i++) {
  const over = i / DYE_SCALE - 0.85;
  HEAT[i] = over <= 0 ? 0 : Math.round(120 * (1 - Math.exp(-1.3 * over)));
}

/**
 * Writes the fluid's dye as opaque RGBA into `out` (length w*h*4). Black means
 * "adds nothing" under additive blending, so solid cells are simply black.
 * Tight loop, no allocation.
 */
export function shadePlasma(fluid: Fluid, out: Uint8ClampedArray): void {
  const { r, g, b, u, v, solid } = fluid;
  const n = fluid.w * fluid.h;
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    if (solid[i] !== 0) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
      out[o + 3] = 255;
      continue;
    }
    const ux = u[i] as number;
    const vy = v[i] as number;
    let boost = (ux * ux + vy * vy) * SHIMMER_K;
    if (boost > SHIMMER_MAX) boost = SHIMMER_MAX;
    const k = DYE_SCALE * (1 + boost);
    // `| 0` also turns NaN into 0.
    let ri = ((r[i] as number) * k) | 0;
    let gi = ((g[i] as number) * k) | 0;
    let bi = ((b[i] as number) * k) | 0;
    ri = ri < 0 ? 0 : ri > 255 ? 255 : ri;
    gi = gi < 0 ? 0 : gi > 255 ? 255 : gi;
    bi = bi < 0 ? 0 : bi > 255 ? 255 : bi;
    const heat = HEAT[ri + gi + bi] as number;
    // Where all three dyes mix, drop part of the shared gray so the blend stays
    // neon instead of milky. The heat term above still whitens truly dense cores.
    const gray = ((ri < gi ? (ri < bi ? ri : bi) : gi < bi ? gi : bi) * VIVID) | 0;
    ri -= gray;
    gi -= gray;
    bi -= gray;
    // The clamped array saturates at 255.
    out[o] = (TONE[ri] as number) + heat;
    out[o + 1] = (TONE[gi] as number) + heat;
    out[o + 2] = (TONE[bi] as number) + heat;
    out[o + 3] = 255;
  }
}
