import type { Renderer } from '../gfx/renderer';
import { stickEmit, stickMoveX } from './curves';

/** Full-ring radius, CSS px, before the settings scale. */
export const STICK_RADIUS_CSS = 40;
/**
 * The stick base never spawns closer than this to the left/right screen edge, so a
 * touch there still has room to steer outward and keeps clear of Android's back gesture.
 */
export const STICK_EDGE_INSET_CSS = 16;
/** A touch is a tap (serve) if it lifts this soon and never strays this far. */
export const TAP_MAX_MS = 200;
export const TAP_SLOP_CSS = 6;

/** Floating stick, in playfield coords (logical buffer minus `playfieldOffsetY`). */
export interface StickState {
  active: boolean;
  pointerId: number;
  baseX: number;
  baseY: number;
  knobX: number;
  knobY: number;
  /** Paddle axis, -1..1. */
  moveX: number;
  /** Plasma axis, -1..1: + = jet (thumb up), - = intake. */
  emit: number;
  /** Where and when the finger landed, and how far it has strayed since (tap detection). */
  downX: number;
  downY: number;
  downTime: number;
  travel: number;
}

export function createStick(): StickState {
  return {
    active: false,
    pointerId: -1,
    baseX: 0,
    baseY: 0,
    knobX: 0,
    knobY: 0,
    moveX: 0,
    emit: 0,
    downX: 0,
    downY: 0,
    downTime: 0,
    travel: 0,
  };
}

export function stickDown(
  s: StickState,
  pointerId: number,
  x: number,
  y: number,
  time: number,
): void {
  s.active = true;
  s.pointerId = pointerId;
  s.baseX = s.knobX = s.downX = x;
  s.baseY = s.knobY = s.downY = y;
  s.moveX = s.emit = 0;
  s.downTime = time;
  s.travel = 0;
}

/**
 * Finger moved to (x, y). Past the rim the base is towed so the knob stays on
 * it, which makes reversing direction instant.
 */
export function stickMove(s: StickState, x: number, y: number, radius: number): void {
  const tx = x - s.downX;
  const ty = y - s.downY;
  s.travel = Math.max(s.travel, Math.sqrt(tx * tx + ty * ty));
  let dx = x - s.baseX;
  let dy = y - s.baseY;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len > radius) {
    const k = radius / len;
    dx *= k;
    dy *= k;
    s.baseX = x - dx;
    s.baseY = y - dy;
  }
  s.knobX = x;
  s.knobY = y;
  if (radius <= 0) {
    s.moveX = s.emit = 0;
    return;
  }
  s.moveX = stickMoveX(dx / radius);
  s.emit = stickEmit(dy / radius);
}

/** Lifts the finger. Returns true when the whole touch was a tap. */
export function stickRelease(s: StickState, time: number, slop: number): boolean {
  const tap = s.active && time - s.downTime <= TAP_MAX_MS && s.travel <= slop;
  stickCancel(s);
  return tap;
}

export function stickCancel(s: StickState): void {
  s.active = false;
  s.pointerId = -1;
  s.moveX = s.emit = 0;
}

// docs/art-direction.md palette.
const RING = '#2de2e6';
const RING_DIM = '#541388';
const KNOB = '#f0f4ff';
const KNOB_GLOW = '#ff2a9d';
const JET = '#ff2a9d';
const INTAKE = '#9d4dff';
const KNOB_R = 4;

/**
 * A thin neon ring and knob. Chevrons at the top and bottom of the ring (pink up =
 * jet, violet down = intake) light up with `emit`, teaching that vertical is plasma.
 */
export function drawStick(r: Renderer, s: StickState, radius: number, opacity: number): void {
  if (!s.active || opacity <= 0) return;
  const ctx = r.ctx;
  const prev = ctx.globalAlpha;
  const R = Math.max(KNOB_R + 4, Math.round(radius));
  const bx = Math.round(s.baseX);
  const by = Math.round(s.baseY);

  ctx.globalAlpha = prev * opacity * 0.6;
  r.circle(bx, by, R + 1, RING_DIM, false);
  ctx.globalAlpha = prev * opacity;
  r.circle(bx, by, R, RING, false);

  const up = Math.max(0, s.emit);
  const down = Math.max(0, -s.emit);
  ctx.globalAlpha = prev * opacity * (0.45 + 0.55 * up);
  chevron(r, bx, by - R + 3, 1, JET, up > 0 ? 4 : 3);
  ctx.globalAlpha = prev * opacity * (0.45 + 0.55 * down);
  chevron(r, bx, by + R - 3, -1, INTAKE, down > 0 ? 4 : 3);

  ctx.globalAlpha = prev * opacity;
  r.circle(s.knobX, s.knobY, KNOB_R + 1, KNOB_GLOW, false);
  r.circle(s.knobX, s.knobY, KNOB_R, KNOB, false);
  r.rect(s.knobX - 1, s.knobY - 1, 2, 2, KNOB);
  ctx.globalAlpha = prev;
}

/** A solid pixel arrowhead with its tip at (x, y); `dir` 1 points up, -1 down. */
function chevron(
  r: Renderer,
  x: number,
  y: number,
  dir: number,
  color: string,
  rows: number,
): void {
  for (let i = 0; i < rows; i++) r.rect(x - i, y + i * dir, i * 2 + 1, 1, color);
}
