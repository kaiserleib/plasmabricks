import { clamp } from '../engine/math';

/** Stick x: a small deadzone so a resting thumb doesn't creep the paddle. */
export const STICK_MOVE_DEADZONE = 0.08;
/** Stick y: wide enough that a pure sideways swipe emits nothing. */
export const STICK_EMIT_DEADZONE = 0.18;
/**
 * Axes reach ±1 at this fraction of the ring radius rather than at the rim, so a
 * diagonal (0.71 per axis on a round stick) still gets near-full move and plasma.
 */
export const STICK_SATURATION = 0.8;

/**
 * Mouse plasma throttle, playfield px (design.md, "Screen and controls"). The band
 * between the two start lines is neutral: it covers where a pointer rests while
 * tracking the ball, down to the paddle (y 372), so nothing fires by accident.
 * Pushing the pointer up the field jets; dropping it below the paddle pulls.
 */
export const MOUSE_JET_Y = 270;
export const MOUSE_FULL_JET_Y = 170;
export const MOUSE_INTAKE_Y = 362;
export const MOUSE_FULL_INTAKE_Y = 394;

/** Deflection (fraction of the radius, signed) -> -1..1 with the deadzone rescaled out. */
export function axis(v: number, deadzone: number): number {
  const a = Math.abs(v);
  if (a <= deadzone) return 0;
  const t = clamp((a - deadzone) / (STICK_SATURATION - deadzone), 0, 1);
  return v < 0 ? -t : t;
}

/** Stick x deflection -> `moveX`. Linear, so paddle speed tracks the thumb. */
export function stickMoveX(nx: number): number {
  return axis(nx, STICK_MOVE_DEADZONE);
}

/**
 * Stick y deflection (+y is down the screen) -> `emit` (+ = jet). Smoothstepped:
 * it eases out of the deadzone and flattens near full, so holding ±1 is easy.
 */
export function stickEmit(ny: number): number {
  const t = axis(-ny, STICK_EMIT_DEADZONE);
  const a = Math.abs(t);
  const s = a * a * (3 - 2 * a);
  return t < 0 ? -s : s;
}

/** Pointer playfield y -> `emit`: jet above the neutral band, intake below it. */
export function mouseEmit(y: number): number {
  const up = MOUSE_JET_Y;
  const down = MOUSE_INTAKE_Y;
  if (y < up) return clamp((up - y) / (up - MOUSE_FULL_JET_Y), 0, 1);
  if (y > down) return -clamp((y - down) / (MOUSE_FULL_INTAKE_Y - down), 0, 1);
  return 0;
}
