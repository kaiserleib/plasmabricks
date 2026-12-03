import type { CapsuleKind, Effects } from '../sim/types';

export interface CapsuleDef {
  kind: CapsuleKind;
  /** Relative drop odds (they sum to 100, so a weight reads as a percentage). */
  weight: number;
  /** Seconds the effect lasts; 0 for instant or counted effects. */
  duration: number;
  /** Fallback draw (no sprite): fill color and letter. */
  color: string;
  letter: string;
}

export const CAPSULE_DEFS: readonly CapsuleDef[] = [
  { kind: 'multiball', weight: 16, duration: 0, color: '#2de2e6', letter: 'M' },
  { kind: 'wide', weight: 17, duration: 20, color: '#3a6bff', letter: 'W' },
  { kind: 'overcharge', weight: 14, duration: 10, color: '#f9c80e', letter: 'O' },
  { kind: 'barrier', weight: 12, duration: 0, color: '#3dffb0', letter: 'B' },
  { kind: 'slow', weight: 14, duration: 10, color: '#9d4dff', letter: 'S' },
  { kind: 'fire', weight: 10, duration: 8, color: '#ff6c11', letter: 'F' },
  { kind: 'catch', weight: 14, duration: 15, color: '#d400ff', letter: 'C' },
  { kind: 'life', weight: 3, duration: 0, color: '#ff2a9d', letter: 'L' },
];

/** The effects that run on a timer, in the order their timers are checked. */
export const TIMED_EFFECTS: readonly (CapsuleKind & keyof Effects)[] = [
  'wide',
  'overcharge',
  'slow',
  'fire',
  'catch',
];

export const CAPSULES = {
  /** Chance a destroyed brick drops one when the level doesn't say. */
  defaultRate: 0.12,
  /** Random drops stop while this many are falling; caches ignore it. */
  maxFalling: 4,
  /** px/s */
  fallSpeed: 55,
  /** How much of the plasma's velocity a capsule picks up. */
  fluidDrift: 0.6,
  /** 1/s: how fast velocity eases toward fall + drift. */
  ease: 4,
  /** Fraction of horizontal speed kept after a side-wall bounce. */
  wallBounce: 0.4,
  /** Hitbox and sprite size, px. */
  w: 14,
  h: 8,
  /** Degrees each multiball clone is turned away from its parent. */
  multiballSpread: 20,
  /** Seconds per animation frame. */
  frameTime: 0.1,
  frames: 4,
} as const;
