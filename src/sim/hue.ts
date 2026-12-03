import { FLUID } from '../content/fluid';

/** Result of the last `rotateDye` call. A scratch vector: read it before calling again. */
export const DYE_OUT: [number, number, number] = [0, 0, 0];

const TAU = Math.PI * 2;
const INV_SQRT3 = 1 / Math.sqrt(3);

/**
 * Turns a dye color around the gray axis by the hue angle for `time`, keeping its
 * brightness. Everything emitted goes through this, so fresh plasma is always a
 * different color from what was laid down a while ago and stands out against it.
 */
export function rotateDye(time: number, r: number, g: number, b: number): void {
  const a = FLUID.hueCycle > 0 ? (time / FLUID.hueCycle) * TAU : 0;
  const c = Math.cos(a);
  const q = Math.sin(a) * INV_SQRT3;
  const k = (1 - c) / 3;
  const r2 = r * (c + k) + g * (k - q) + b * (k + q);
  const g2 = r * (k + q) + g * (c + k) + b * (k - q);
  const b2 = r * (k - q) + g * (k + q) + b * (c + k);
  DYE_OUT[0] = r2 > 0 ? r2 : 0;
  DYE_OUT[1] = g2 > 0 ? g2 : 0;
  DYE_OUT[2] = b2 > 0 ? b2 : 0;
}
