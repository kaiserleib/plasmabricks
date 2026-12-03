/** Tunables for level devices (src/game/devices). Level data may override the defaults per device. */
export const DEVICES = {
  /** Devices per level; extra entries in `LevelDef.devices` are ignored. */
  max: 12,
  vent: {
    /** Target flow speed at the mouth, px/s. */
    power: 120,
    /** Splat radius = jet width, px. */
    radius: 12,
    /** Mouth distance from the device center along `dir`, px (the sprite is 12 px). */
    mouth: 6,
    /**
     * Measured on the solver: a steady splat of acceleration `a` and radius `r`
     * settles at about 0.79 * sqrt(a * r) px/s at the mouth, so
     * a = power² / (gain * r) with gain = 0.79².
     */
    gain: 0.62,
    /** Pulsing vents fade in and out over this long, seconds. */
    ramp: 0.3,
    /** Dye per second at full blast. The jet carries it off at once, so this reads as a tint. */
    dyeRate: 7,
    dyeRadius: 8,
    /** Sprite frames per second at full blast. */
    animFps: 12,
  },
  vortex: {
    /** Target tangential speed on the ring, px/s. */
    power: 120,
    /** Reach, px. Flow at this distance is roughly 40% of `power`. */
    radius: 36,
    points: 6,
    /** Ring radius and splat radius as fractions of `radius`. */
    ring: 0.5,
    splat: 0.33,
    /** Measured: ring speed ≈ sqrt(a * radius), so a = power² / (gain * radius). */
    gain: 1,
    /** Dye per second per ring point. Spread over the ring and stirred outward, so it stays a faint halo. */
    dyeRate: 3,
    dyeSplat: 0.2,
    animFps: 8,
  },
  bumper: {
    radius: 7,
    /** Speed added to the ball along the normal, px/s. */
    kick: 60,
    /** Seconds it stays lit after a hit. */
    litTime: 0.15,
    /** One-shot shove to the plasma away from the bumper, px/s, and its dye. */
    puffSpeed: 140,
    puffRadius: 10,
    puffDye: 0.7,
  },
  /** Default dye per zone (index = zone - 1): pink, cyan, magenta, mint. */
  zoneDye: [
    [1, 0.17, 0.62],
    [0.18, 0.89, 0.9],
    [0.83, 0, 1],
    [0.24, 1, 0.69],
  ] as readonly (readonly [number, number, number])[],
} as const;

/** Per-second acceleration that makes a vent of this splat radius blow at `power` px/s. */
export function ventAccel(power: number, radius: number): number {
  const a = (power * power) / (DEVICES.vent.gain * Math.max(radius, 4));
  return power < 0 ? -a : a;
}

/** Per-second acceleration at each ring point for a vortex turning at `power` px/s. */
export function vortexAccel(power: number, radius: number): number {
  const a = (power * power) / (DEVICES.vortex.gain * Math.max(radius, 8));
  return power < 0 ? -a : a;
}
