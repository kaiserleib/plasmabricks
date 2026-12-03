/** What a brick does beyond taking hits. Behaviors live in src/game/bricks (T10). */
export type BrickSpecial =
  | 'none'
  /** Bursts dye and an outward shove into the plasma when destroyed. */
  | 'cell'
  /** Destroys (damages by 9) the 8 neighbours when destroyed. */
  | 'bomb'
  /** Splits the ball that broke it: one extra ball. */
  | 'prism'
  /** Always drops a capsule. */
  | 'cache';

export interface BrickDef {
  /** Layout character. */
  ch: string;
  id: string;
  hp: number;
  score: number;
  indestructible: boolean;
  special: BrickSpecial;
  /** Sprite id; multi-hp bricks use frames for damage states (frame = maxHp - hp). */
  sprite: string;
  /** Dye color released when it breaks, 0..1 rgb. */
  dye: readonly [number, number, number];
}

function def(
  ch: string,
  id: string,
  hp: number,
  score: number,
  dye: readonly [number, number, number],
  special: BrickSpecial = 'none',
  indestructible = false,
): BrickDef {
  return { ch, id, hp, score, indestructible, special, sprite: `brick_${id}`, dye };
}

/**
 * Index 0 is "no brick". The index is the value stored in BrickGrid.type, so
 * append only; never reorder.
 */
export const BRICKS: readonly (BrickDef | null)[] = [
  null,
  def('a', 'pink', 1, 10, [1.0, 0.25, 0.7]),
  def('b', 'orange', 1, 10, [1.0, 0.55, 0.15]),
  def('c', 'yellow', 1, 10, [1.0, 0.9, 0.25]),
  def('d', 'mint', 1, 10, [0.25, 1.0, 0.7]),
  def('e', 'cyan', 1, 10, [0.2, 0.85, 1.0]),
  def('f', 'violet', 1, 10, [0.65, 0.35, 1.0]),
  def('2', 'chrome', 2, 25, [0.8, 0.85, 1.0]),
  def('3', 'obsidian', 3, 40, [0.5, 0.3, 0.9]),
  def('#', 'steel', 1, 0, [0.6, 0.6, 0.7], 'none', true),
  def('P', 'cell', 1, 20, [0.3, 1.0, 1.0], 'cell'),
  def('B', 'bomb', 1, 20, [1.0, 0.4, 0.2], 'bomb'),
  def('M', 'prism', 1, 30, [1.0, 1.0, 1.0], 'prism'),
  def('K', 'cache', 1, 15, [1.0, 0.85, 0.3], 'cache'),
];

const byChar = new Map<string, number>();
BRICKS.forEach((b, i) => {
  if (b) byChar.set(b.ch, i);
});

/** Brick type index for a layout character; 0 for '.', ' ' and anything unknown. */
export function brickTypeOf(ch: string): number {
  return byChar.get(ch) ?? 0;
}

/**
 * Feel numbers for the bricks module (src/game/bricks). Forces are one-shot
 * velocity pushes in px/s (about half survives the first fluid step); dye
 * amounts scale the brick's `dye` color.
 */
export const BRICK_FX = {
  /** Sprite animation rate for the special bricks. */
  animFps: 6,
  /** Every destroyed brick: a dye puff and one light shove from its own cells. */
  puffDye: 0.55,
  puffDyeRadius: 12,
  puffForce: 60,
  puffForceRadius: 10,
  /**
   * Plasma cell: eight outward pushes on a ring plus a large bloom. The splats
   * must not overlap much (radius well under ring * 0.4): a smooth radial field
   * is pure compression and the solver projects all of it away.
   */
  cellForce: 260,
  cellRing: 30,
  cellForceRadius: 12,
  cellDye: 1.1,
  cellDyeRadius: 34,
  cellShake: 1,
  cellShakeDur: 0.12,
  /** Bomb: seconds between the bomb breaking and its blast reaching the neighbours. */
  bombFuse: 0.08,
  bombDamage: 9,
  bombForce: 240,
  bombRing: 24,
  bombForceRadius: 10,
  /** Blast dye color (orange), already scaled. */
  bombDye: [0.9, 0.4, 0.08],
  bombDyeRadius: 26,
  bombShake: 2.5,
  bombShakeDur: 0.2,
  bombHitstop: 0.03,
  /** Prism: the split ball leaves at least this far off vertical (sine of the angle). */
  prismMinSpread: 0.35,
} as const;
