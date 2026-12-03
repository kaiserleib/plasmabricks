import { normalizeStars, type LevelRecord, type Stars } from '../meta';

export interface ResultSummary {
  score: number;
  /** Stars earned this time. */
  stars: Stars;
  /** Best score after this result. */
  best: number;
  /** Best score before it (0 = never cleared). */
  prevBest: number;
  /** Best stars after this result: a worse replay never takes stars away. */
  bestStars: Stars;
  newBest: boolean;
  firstClear: boolean;
}

/** What the results screen shows, worked out from the record as it was before this clear. */
export function summarizeResult(
  prev: Readonly<LevelRecord> | undefined,
  score: number,
  stars: number,
): ResultSummary {
  const s = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const st = normalizeStars(stars);
  const prevBest = prev?.best ?? 0;
  const prevStars = prev?.stars ?? 0;
  return {
    score: s,
    stars: st,
    best: Math.max(prevBest, s),
    prevBest,
    bestStars: st > prevStars ? st : prevStars,
    newBest: s > prevBest,
    firstClear: !prev || prev.clears === 0,
  };
}

/** The value a counter shows `t` seconds into a `dur`-second count-up (ease-out). */
export function countUp(target: number, t: number, dur: number): number {
  if (t >= dur || dur <= 0) return target;
  if (t <= 0) return 0;
  const k = 1 - (1 - t / dur) ** 3;
  return Math.floor(target * k);
}

/** How many stars have landed `t` seconds in, one every `interval` after `delay`. */
export function starsShown(stars: number, t: number, delay: number, interval: number): number {
  if (t < delay) return 0;
  return Math.min(stars, Math.floor((t - delay) / interval) + 1);
}

/** 12345 → "12,345". */
export function formatScore(n: number): string {
  const s = String(Math.max(0, Math.floor(n)));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ',';
    out += s[i];
  }
  return out;
}
