/** Tunables for the paddle and its plasma nozzle (src/game/paddle). */

/** Dye per second at full strength, per splat. [r, g, b]. */
export type DyeRate = readonly [number, number, number];

export const PADDLE = {
  /** Stick/keys top speed, px/s. */
  maxSpeed: 300,
  /** Seconds for the stick to take the paddle from rest to `maxSpeed`. */
  accelTime: 0.06,
  /** Mouse mode: top speed toward the pointer, px/s. */
  mouseSpeed: 900,
  /** Width while the wide effect runs, and the seconds a full change takes. */
  wideW: 54,
  widenTime: 0.15,

  /** |Intent.emit| below this counts as off, so a resting thumb costs nothing. */
  deadzone: 0.02,
  /** Reserve per second at full jet / full intake. */
  jetDrain: 1 / 3.2,
  intakeDrain: 0.5 / 3.2,
  /** Reserve per second once nothing has been emitted for `rechargeDelay` seconds. */
  recharge: 1 / 4,
  rechargeDelay: 0.35,
  /**
   * After running dry the nozzle stays shut until the throttle is released or the
   * reserve is back to this, so a held throttle sputters in bursts instead of
   * dribbling one tick at a time.
   */
  resumeAt: 0.2,
  /** Force multiplier while overcharged. */
  overchargeForce: 1.4,

  jet: {
    /**
     * px/s² per splat at full throttle. `Fluid.addForce` adds velocity, so the
     * system passes this × dt. See T02's table: 12000 ≈ 355 px/s at the nozzle
     * and ≈ 535 px/s in the plume.
     */
    accel: 12000,
    /** accel ∝ emit^curve: above 1 makes half throttle a gentle updraft. */
    curve: 3,
    /** Splats sit about this far apart across the paddle top, px. */
    spacing: 6,
    radius: 10,
    /** Splat centers sit this far above the paddle's top edge, px. */
    lift: 4,
    /** Share of the jet force thrown sideways at full paddle speed. */
    lean: 0.35,
    /**
     * The jet sways by up to this share of its force, on two slow sines of world
     * time, so a held jet sheds eddies left and right instead of standing as a
     * straight column.
     */
    flutter: 0.14,
    flutterHz: [1.3, 2.9] as readonly [number, number],
    dyeRadius: 9,
    /**
     * 0..1: how far the outermost splats stay toward `dyeLow` at full throttle, so
     * a hot jet keeps a cool sheath that shows up its shear layers.
     */
    edgeCool: 0.45,
    /** Low throttle: cyan. Blends linearly with emit to `dyeHigh`. */
    dyeLow: [0.6, 7, 7.5] as DyeRate,
    /** Full throttle: hot pink. */
    dyeHigh: [11.5, 1.2, 6] as DyeRate,
    /** Added to every channel while overcharged. */
    dyeOvercharge: 3.5,
  },

  intake: {
    /** px/s² per point at full intake, aimed at the nozzle center. */
    accel: 5200,
    radius: 14,
    /** The cone: offsets from the paddle's top center, px. */
    points: [
      [0, -22],
      [-13, -40],
      [13, -40],
      [0, -54],
      [-26, -68],
      [26, -68],
    ] as readonly (readonly [number, number])[],
    dyeRadius: 12,
    /** Violet. */
    dye: [3.2, 1.1, 5.6] as DyeRate,
  },
} as const;
