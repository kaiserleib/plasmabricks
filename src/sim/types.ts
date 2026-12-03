// Core contracts. Change only additively; note changes in your ticket's "Contract changes".

export type EntityId = number;

/** Playfield, logical px. Origin top-left, +y down. */
export const WORLD_W = 240;
export const WORLD_H = 400;

/** Fluid grid: CELL px per cell, covering the whole playfield. */
export const CELL = 4;
export const GRID_W = WORLD_W / CELL; // 60
export const GRID_H = WORLD_H / CELL; // 100

/** Brick lattice. A brick is exactly 5×3 fluid cells. */
export const BRICK_COLS = 12;
export const BRICK_ROWS = 18;
export const BRICK_W = 20;
export const BRICK_H = 12;
/** y of the top edge of brick row 0 (a multiple of CELL). */
export const BRICK_TOP = 28;

/** Paddle center line. */
export const PADDLE_Y = 372;
export const PADDLE_H = 6;
export const PADDLE_BASE_W = 36;
export const BALL_R = 3;

/** One tick of player intent. Written before any system runs (input module, bots, tests). */
export interface Intent {
  /** Stick x, -1..1. Used when `targetX` is null. */
  moveX: number;
  /** Mouse mode: the playfield x the paddle should move toward; null on stick/keys. */
  targetX: number | null;
  /** Plasma: +1 = full jet upward, -1 = full intake (pull toward the paddle), 0 = off. */
  emit: number;
  /** True on the tick the player taps/clicks/presses confirm. Serves a stuck ball. */
  launch: boolean;
}

/** Every pooled entity. `active=false` means the slot is free. */
export interface Body {
  active: boolean;
  id: EntityId;
  /** Center, logical px. */
  x: number;
  y: number;
  /** For render interpolation; set at the start of each tick by the owning system. */
  prevX: number;
  prevY: number;
  /** px / second */
  vx: number;
  vy: number;
  r: number;
}

export interface Ball extends Body {
  /** Riding the paddle, waiting to be served (or caught). */
  stuck: boolean;
  /** Offset from the paddle center while stuck. */
  stuckDx: number;
  /** Seconds since spawn. */
  age: number;
}

export type CapsuleKind =
  'multiball' | 'wide' | 'overcharge' | 'barrier' | 'slow' | 'fire' | 'catch' | 'life';

export interface Capsule extends Body {
  kind: CapsuleKind;
  t: number;
}

export interface Paddle {
  /** Center x; y is PADDLE_Y. */
  x: number;
  y: number;
  prevX: number;
  vx: number;
  /** Current width (wide capsule changes it); height is PADDLE_H. */
  w: number;
  h: number;
  /** Plasma reserve, 0..1. */
  energy: number;
  /** Emission actually applied this tick, -1..1 (0 when out of energy). */
  emit: number;
}

/**
 * Timed effects from capsules, seconds remaining (0 = off). The capsules module
 * owns the timers; paddle and ball read them. `barrier` is a count of floor saves.
 */
export interface Effects {
  wide: number;
  overcharge: number;
  slow: number;
  fire: number;
  catch: number;
  barrier: number;
}

/**
 * Extra things a ball bounces off besides walls, paddle and bricks: bumpers and
 * bosses. The ball system resolves these; owners push them at level start and
 * flip `active`. Cleared on every level load.
 */
export interface Collider {
  active: boolean;
  shape: 'box' | 'circle';
  /** Center. */
  x: number;
  y: number;
  /** Box half extents; ignored for circles. */
  hw: number;
  hh: number;
  /** Circle radius; ignored for boxes. */
  r: number;
  /** Extra speed added along the normal on bounce, px/s (bumpers). */
  kick: number;
  onHit: ((w: import('./world').World, ball: Ball, c: Collider) => void) | null;
}

/**
 * The plasma: an incompressible 2D fluid on a GRID_W × GRID_H grid plus three dye
 * channels. Arrays are row-major, index = gx + gy * w, values at cell centers.
 * Implemented in src/sim/fluid/ (T02).
 */
export interface Fluid {
  readonly w: number;
  readonly h: number;
  readonly cell: number;
  /** Velocity, px / second. */
  readonly u: Float32Array;
  readonly v: Float32Array;
  /** Dye, 0..1 nominal (may overshoot briefly; renderers clamp). */
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
  /** 1 = obstacle cell (bricks, bosses). Velocity is zero inside; flow goes around. */
  readonly solid: Uint8Array;
  /** Adds velocity (px/s) with a smooth falloff of `radius` px around playfield (x, y). */
  addForce(x: number, y: number, fx: number, fy: number, radius: number): void;
  /** Adds dye with the same falloff. */
  addDye(x: number, y: number, r: number, g: number, b: number, radius: number): void;
  /** Bilinear sample of the velocity at a playfield point; 0 outside or in solids. */
  sampleU(x: number, y: number): number;
  sampleV(x: number, y: number): number;
  /** Marks the cells under a playfield rect (x, y = top-left) solid or free. */
  setSolidRect(x: number, y: number, w: number, h: number, solid: boolean): void;
  /** Zeroes velocity and dye; keeps the solid mask. */
  clear(): void;
  clearSolids(): void;
  step(dt: number): void;
}
