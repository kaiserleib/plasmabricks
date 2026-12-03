import { BRICKS, brickTypeOf, type BrickDef } from '../content/bricks';
import type { DamageCause } from '../engine/events';
import { BRICK_COLS, BRICK_H, BRICK_ROWS, BRICK_TOP, BRICK_W, type Ball } from './types';
import type { World } from './world';

/** The brick lattice. Index = col + row * BRICK_COLS. */
export interface BrickGrid {
  /** 0 = empty, else an index into content BRICKS. */
  readonly type: Uint8Array;
  readonly hp: Uint8Array;
  /** Seconds of hit-flash left; decayed by the bricks module. */
  readonly flash: Float32Array;
  /** Destructible bricks left. The level is clear at 0 (plus the boss, if any). */
  remaining: number;
}

export function createBrickGrid(): BrickGrid {
  const n = BRICK_COLS * BRICK_ROWS;
  return {
    type: new Uint8Array(n),
    hp: new Uint8Array(n),
    flash: new Float32Array(n),
    remaining: 0,
  };
}

export function brickIndex(col: number, row: number): number {
  return col + row * BRICK_COLS;
}

export function inLattice(col: number, row: number): boolean {
  return col >= 0 && col < BRICK_COLS && row >= 0 && row < BRICK_ROWS;
}

/** Left edge of a column / top edge of a row, playfield px. */
export function brickLeft(col: number): number {
  return col * BRICK_W;
}
export function brickTop(row: number): number {
  return BRICK_TOP + row * BRICK_H;
}
export function brickCenterX(col: number): number {
  return col * BRICK_W + BRICK_W / 2;
}
export function brickCenterY(row: number): number {
  return BRICK_TOP + row * BRICK_H + BRICK_H / 2;
}
/** Lattice column / row containing a playfield coordinate (may be out of range). */
export function colAt(x: number): number {
  return Math.floor(x / BRICK_W);
}
export function rowAt(y: number): number {
  return Math.floor((y - BRICK_TOP) / BRICK_H);
}

/** The brick type index at a lattice cell; 0 when empty or outside the lattice. */
export function brickAt(g: BrickGrid, col: number, row: number): number {
  return inLattice(col, row) ? (g.type[col + row * BRICK_COLS] as number) : 0;
}

export function brickDef(type: number): BrickDef | null {
  return BRICKS[type] ?? null;
}

/** Places (type > 0) or removes (type 0) a brick, keeping `remaining` and the fluid mask in step. */
export function setBrick(w: World, col: number, row: number, type: number): void {
  if (!inLattice(col, row)) return;
  const g = w.bricks;
  const i = col + row * BRICK_COLS;
  const old = brickDef(g.type[i] as number);
  if (old && !old.indestructible) g.remaining--;
  const def = brickDef(type);
  g.type[i] = def ? type : 0;
  g.hp[i] = def ? def.hp : 0;
  g.flash[i] = 0;
  if (def && !def.indestructible) g.remaining++;
  w.fluid.setSolidRect(brickLeft(col), brickTop(row), BRICK_W, BRICK_H, def !== null);
}

export function clearBricks(w: World): void {
  w.bricks.type.fill(0);
  w.bricks.hp.fill(0);
  w.bricks.flash.fill(0);
  w.bricks.remaining = 0;
  w.fluid.clearSolids();
}

/** Fills the lattice from layout rows (see LevelDef.rows). Clears what was there. */
export function loadBricks(w: World, rows: readonly string[]): void {
  clearBricks(w);
  for (let row = 0; row < rows.length && row < BRICK_ROWS; row++) {
    const line = rows[row] as string;
    for (let col = 0; col < line.length && col < BRICK_COLS; col++) {
      const t = brickTypeOf(line[col] as string);
      if (t) setBrick(w, col, row, t);
    }
  }
}

/**
 * The one way bricks take damage. Emits `brickHit` or `brickDestroyed` (score,
 * drops, specials and fx all hang off those). Returns true when there was a
 * brick to hit, so the caller knows to bounce.
 */
export function damageBrick(
  w: World,
  col: number,
  row: number,
  amount: number,
  cause: DamageCause,
  ball: Ball | null = null,
): boolean {
  if (!inLattice(col, row)) return false;
  const g = w.bricks;
  const i = col + row * BRICK_COLS;
  const type = g.type[i] as number;
  const def = brickDef(type);
  if (!def) return false;
  const x = brickCenterX(col);
  const y = brickCenterY(row);
  g.flash[i] = 0.1;
  if (def.indestructible) {
    w.events.emit('brickHit', { col, row, type, hpLeft: -1, x, y });
    return true;
  }
  const hp = (g.hp[i] as number) - amount;
  if (hp > 0) {
    g.hp[i] = hp;
    w.events.emit('brickHit', { col, row, type, hpLeft: hp, x, y });
    return true;
  }
  g.type[i] = 0;
  g.hp[i] = 0;
  g.remaining--;
  w.run.bricksBroken++;
  w.fluid.setSolidRect(brickLeft(col), brickTop(row), BRICK_W, BRICK_H, false);
  w.events.emit('brickDestroyed', { col, row, type, x, y, cause, ball });
  return true;
}
