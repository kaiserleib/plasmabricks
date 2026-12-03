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
    gain: 1.3,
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

/**
 * The house's own nozzles: with no second player to blow plasma back, every level has
 * jets in the ceiling and the side walls that take turns firing against the paddle's
 * plume. They keep the field moving and colored even when the player's jet is off.
 */
export interface RivalJet {
  x: number;
  y: number;
  /** Radians, 0 = right, PI/2 = down. */
  dir: number;
  /** Seconds into the shared cycle at which this jet opens. */
  phase: number;
  dye: readonly [number, number, number];
}

const HALF_PI = Math.PI / 2;
export const RIVALS = {
  /** Flow speed at the mouth, px/s. */
  power: 190,
  /** Share of `power` by zone (index = zone - 1): the first levels get a breeze, not a gale. */
  zonePower: [0.65, 0.8, 0.9, 1] as readonly number[],
  radius: 12,
  /** Each jet is open for `on` seconds of every `period`. */
  on: 4.5,
  period: 9,
  /** Seconds to fade in and out. */
  ramp: 0.4,
  /** The jet direction swings by this many radians, slowly, so it sheds eddies. */
  sway: 0.45,
  swayHz: 0.23,
  dyeRate: 10,
  dyeRadius: 10,
  jets: [
    { x: 40, y: 16, dir: HALF_PI, phase: 0, dye: [0.1, 0.85, 1] },
    { x: 120, y: 16, dir: HALF_PI, phase: 3, dye: [0.55, 0.2, 1] },
    { x: 200, y: 16, dir: HALF_PI, phase: 6, dye: [0.1, 0.85, 1] },
    { x: 5, y: 270, dir: -0.25, phase: 1.5, dye: [0.2, 1, 0.6] },
    { x: 235, y: 300, dir: Math.PI + 0.25, phase: 6, dye: [1, 0.8, 0.15] },
  ] as readonly RivalJet[],
} as const;
