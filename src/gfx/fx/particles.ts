import {
  BLUE,
  CHROME,
  CYAN,
  MAGENTA,
  MINT,
  OBSIDIAN,
  ORANGE,
  PINK,
  STEEL,
  VIOLET,
  WHITE,
  YELLOW,
  type NeonRamp,
} from '../palette';
import type { Renderer } from '../renderer';

export const PARTICLE_CAPACITY = 384;
/** Above this many live particles, new sparks are skipped so shards and bursts still fit. */
export const SPARK_SOFT_CAP = 288;

export const PK = {
  /** Square that falls: brick shards, confetti. Starts at the ramp's light, cools to dark. */
  shard: 0,
  /** 1 px head with a 1-tick tail. Starts white-hot. */
  spark: 1,
  /** Expanding outline circle. */
  ring: 2,
  /** Vertical line `size` px long. */
  streak: 3,
} as const;
export type ParticleKind = (typeof PK)[keyof typeof PK];

/** Color ramps, as indices into the pool's color table. */
export const RAMP = {
  pink: 0,
  orange: 1,
  yellow: 2,
  mint: 3,
  cyan: 4,
  violet: 5,
  magenta: 6,
  blue: 7,
  chrome: 8,
  steel: 9,
  obsidian: 10,
  white: 11,
} as const;
export type RampId = (typeof RAMP)[keyof typeof RAMP];

/** The six brick neons, for confetti and core bursts. */
export const NEON_RAMPS: readonly RampId[] = [
  RAMP.pink,
  RAMP.orange,
  RAMP.yellow,
  RAMP.mint,
  RAMP.cyan,
  RAMP.violet,
];

// Same order as RAMP (white is appended below).
const SOURCES: readonly NeonRamp[] = [
  PINK,
  ORANGE,
  YELLOW,
  MINT,
  CYAN,
  VIOLET,
  MAGENTA,
  BLUE,
  CHROME,
  STEEL,
  OBSIDIAN,
];

// Four steps per ramp, hottest first. Obsidian's base is near black, so it runs a step hotter.
const STEPS = 4;
const COLORS: readonly (readonly string[])[] = [
  ...SOURCES.map((r) =>
    r === OBSIDIAN ? [r.hot, r.hot, r.light, r.base] : [r.hot, r.light, r.base, r.dark],
  ),
  [WHITE, WHITE, CHROME.hot, CHROME.light],
];

/** Index of a palette ramp in the color table (white when it isn't one of the neons). */
export function rampIdOf(ramp: NeonRamp | undefined): RampId {
  const i = ramp ? SOURCES.indexOf(ramp) : -1;
  return (i >= 0 ? i : RAMP.white) as RampId;
}

/** One color of a ramp, 0 = hottest; the default is its base neon. */
export function rampColor(ramp: RampId, step = 2): string {
  return (COLORS[ramp] as readonly string[])[step] as string;
}

/**
 * Structure-of-arrays particle pool. Dead particles are swap-removed, so live
 * ones are always packed in [0, count). Never allocates after construction.
 */
export class ParticlePool {
  readonly capacity: number;
  count = 0;
  /** Total particles ever accepted (tests and debug overlays). */
  spawned = 0;
  /** Spawns refused because the pool was full or sparks were throttled. */
  dropped = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  /** Downward acceleration, px/s². */
  readonly g: Float32Array;
  /** Per-second velocity retention factor (1 = no drag). */
  readonly drag: Float32Array;
  readonly life: Float32Array;
  readonly ttl: Float32Array;
  readonly size: Float32Array;
  /** Rings: radius growth in px/s. */
  readonly grow: Float32Array;
  readonly kind: Uint8Array;
  readonly ramp: Uint8Array;

  constructor(capacity = PARTICLE_CAPACITY) {
    this.capacity = capacity;
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.g = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.ttl = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.grow = new Float32Array(capacity);
    this.kind = new Uint8Array(capacity);
    this.ramp = new Uint8Array(capacity);
  }

  /** Returns the slot index, or -1 when dropped. Never throws. */
  spawn(
    kind: ParticleKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    ttl: number,
    ramp: RampId,
    size = 1,
    gravity = 0,
    drag = 1,
    grow = 0,
  ): number {
    if (
      this.count >= this.capacity ||
      !(ttl > 0) ||
      (kind === PK.spark && this.count > SPARK_SOFT_CAP)
    ) {
      this.dropped++;
      return -1;
    }
    const i = this.count++;
    this.spawned++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.g[i] = gravity;
    this.ttl[i] = ttl;
    this.life[i] = 0;
    this.ramp[i] = ramp;
    this.size[i] = size;
    this.drag[i] = drag;
    this.grow[i] = grow;
    this.kind[i] = kind;
    return i;
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.count) {
      const life = (this.life[i] as number) + dt;
      if (life >= (this.ttl[i] as number)) {
        this.kill(i);
        continue;
      }
      this.life[i] = life;
      let vx = this.vx[i] as number;
      let vy = (this.vy[i] as number) + (this.g[i] as number) * dt;
      const d = this.drag[i] as number;
      if (d < 1) {
        const k = Math.pow(d, dt);
        vx *= k;
        vy *= k;
      }
      this.vx[i] = vx;
      this.vy[i] = vy;
      this.x[i] = (this.x[i] as number) + vx * dt;
      this.y[i] = (this.y[i] as number) + vy * dt;
      i++;
    }
  }

  clear(): void {
    this.count = 0;
  }

  /** `back`: seconds to extrapolate backwards from the last tick (render interpolation). */
  draw(r: Renderer, tick: number, back = 0): void {
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const kind = this.kind[i] as number;
      const t = (this.life[i] as number) / (this.ttl[i] as number);
      const colors = COLORS[this.ramp[i] as number] as readonly string[];
      const x = (this.x[i] as number) - (this.vx[i] as number) * back;
      const y = (this.y[i] as number) - (this.vy[i] as number) * back;
      const s = this.size[i] as number;
      switch (kind) {
        case PK.shard: {
          // Flicker out over the last quarter instead of fading (no alpha in this look).
          if (t > 0.75 && ((tick + i) & 1) !== 0) break;
          const ci = 1 + Math.min(STEPS - 2, (t * (STEPS - 1)) | 0);
          r.rect(x - s / 2, y - s / 2, s, s, colors[ci] as string);
          if (s > 1 && t < 0.5) r.rect(x - s / 2, y - s / 2, 1, 1, colors[0] as string);
          break;
        }
        case PK.spark: {
          const ci = Math.min(STEPS - 1, (t * STEPS) | 0);
          const tail = colors[Math.min(STEPS - 1, ci + 1)] as string;
          r.rect(x - (this.vx[i] as number) / 60, y - (this.vy[i] as number) / 60, 1, 1, tail);
          r.rect(x, y, s, s, colors[ci] as string);
          break;
        }
        case PK.ring: {
          const ci = Math.min(STEPS - 1, (t * STEPS) | 0);
          const rad = s + (this.grow[i] as number) * (this.life[i] as number);
          r.circle(x, y, rad, colors[ci] as string, false);
          break;
        }
        case PK.streak: {
          const ci = Math.min(STEPS - 1, (t * STEPS) | 0);
          r.rect(x, y - s, 1, s, colors[Math.min(STEPS - 1, ci + 1)] as string);
          r.rect(x, y - (s >> 1), 1, s >> 1, colors[ci] as string);
          break;
        }
      }
    }
  }

  private kill(i: number): void {
    const last = --this.count;
    if (i === last) return;
    this.x[i] = this.x[last] as number;
    this.y[i] = this.y[last] as number;
    this.vx[i] = this.vx[last] as number;
    this.vy[i] = this.vy[last] as number;
    this.g[i] = this.g[last] as number;
    this.drag[i] = this.drag[last] as number;
    this.life[i] = this.life[last] as number;
    this.ttl[i] = this.ttl[last] as number;
    this.size[i] = this.size[last] as number;
    this.grow[i] = this.grow[last] as number;
    this.kind[i] = this.kind[last] as number;
    this.ramp[i] = this.ramp[last] as number;
  }
}
