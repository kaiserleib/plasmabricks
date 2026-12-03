/** Tunables for the plasma solver (src/sim/fluid). */
export interface FluidTuning {
  /** Pressure solver sweeps per step (red-black SOR, warm-started from the last step). */
  iterations: number;
  /**
   * SOR over-relaxation, 1 = plain Gauss–Seidel. Higher settles field-wide pressure
   * (flow in and out of nearly sealed pockets) faster but leaves more cell-level
   * error; above ~1.85 the latter wins.
   */
  overRelax: number;
  /** Exponential velocity loss, 1/s. */
  velocityDamping: number;
  /**
   * Exponential dye fade, 1/s. Keep it equal to `velocityDamping`: then color fades
   * with the current that carried it, and the dye shows where the flow is.
   */
  dyeFade: number;
  /** Hard clamp on speed, px/s. */
  maxSpeed: number;
  /** Hard clamp on each dye channel. */
  maxDye: number;
  /**
   * Vorticity confinement strength, 1/s. 0 = off. It feeds spin back into eddies,
   * small ones most. Keep it at or below `velocityDamping`: above it the smallest
   * eddies gain faster than they lose and standing vortices (the Undertow core) break up.
   */
  vorticity: number;
  /**
   * 0..1: how much of the semi-Lagrangian smoothing error the velocity advection
   * puts back (MacCormack correction). 0 = classic Stam, soft and syrupy, and about
   * 20% cheaper. 1 = jets stay narrow and eddies keep their spin.
   */
  sharpen: number;
  /**
   * Seconds for emitted dye to travel once around the color wheel. 0 = fixed colors.
   */
  hueCycle: number;
}

export const FLUID: FluidTuning = {
  iterations: 16,
  overRelax: 1.75,
  velocityDamping: 0.12,
  dyeFade: 0.12,
  maxSpeed: 900,
  maxDye: 4,
  vorticity: 0.12,
  sharpen: 1,
  hueCycle: 40,
};
