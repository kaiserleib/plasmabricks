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
  /** Exponential dye fade, 1/s. */
  dyeFade: number;
  /** Hard clamp on speed, px/s. */
  maxSpeed: number;
  /** Hard clamp on each dye channel. */
  maxDye: number;
  /**
   * Vorticity confinement strength, 1/s. 0 = off. It feeds spin back into eddies,
   * small ones most. Keep it below `velocityDamping`: at or above it the smallest
   * eddies gain as fast as they lose and the field never comes to rest.
   */
  vorticity: number;
  /**
   * 0..1: how much of the semi-Lagrangian smoothing error the velocity advection
   * puts back (MacCormack correction). 0 = classic Stam, soft and syrupy, and about
   * 20% cheaper. 1 = jets stay narrow and eddies keep their spin.
   */
  sharpen: number;
}

export const FLUID: FluidTuning = {
  iterations: 16,
  overRelax: 1.75,
  velocityDamping: 0.6,
  dyeFade: 0.35,
  maxSpeed: 900,
  maxDye: 4,
  vorticity: 0.5,
  sharpen: 1,
};
