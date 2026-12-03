import { BRICKS, brickTypeOf } from '../bricks';
import { TUNING } from '../tuning';
import type { DeviceDef, LevelDef } from './types';

export interface LevelSpec {
  id: string;
  name: string;
  rows: readonly string[];
  devices?: readonly DeviceDef[];
  ballSpeed: number;
  capsuleRate: number;
  boss?: string;
  /** Overrides the computed second-star score. */
  starScore?: number;
}

/** What breaking every brick once is worth at combo ×1. */
export function brickScoreSum(rows: readonly string[]): number {
  let sum = 0;
  for (const line of rows) for (const ch of line) sum += BRICKS[brickTypeOf(ch)]?.score ?? 0;
  return sum;
}

/** Lattice cells holding the given layout character. */
export function cellsOf(rows: readonly string[], ch: string): { col: number; row: number }[] {
  const out: { col: number; row: number }[] = [];
  rows.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) if (line[col] === ch) out.push({ col, row });
  });
  return out;
}

/**
 * Fills in what follows from the zone: song (cores get the core song),
 * background, and a star score of a decent combo run, rounded to 50.
 */
export function defineLevel(zone: number, spec: LevelSpec): LevelDef {
  const star =
    spec.starScore ??
    brickScoreSum(spec.rows) * TUNING.starScoreFactor + (spec.boss ? TUNING.coreStarBonus : 0);
  return {
    ...spec,
    zone,
    song: spec.boss ? 'core' : `zone${zone}`,
    bg: `zone${zone}`,
    starScore: Math.round(star / 50) * 50,
  };
}
