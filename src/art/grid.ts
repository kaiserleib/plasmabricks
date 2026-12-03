// Helpers for composing string-grid sprites: stamping a patch onto a base grid and
// painting a grid from a per-pixel function (for swirls and discs that would be
// tedious and error-prone to type by hand).
import type { NeonRamp } from '../gfx/palette';
import { gridRows } from '../gfx/sprite';

/** Stamps `patch` onto `base` at (x, y). `.` in the patch keeps the base pixel; `_` erases it. */
export function over(base: string, patch: string, x = 0, y = 0): string {
  const out = gridRows(base).map((r) => r.split(''));
  gridRows(patch).forEach((row, py) => {
    const dst = out[y + py];
    if (!dst) return;
    for (let px = 0; px < row.length; px++) {
      const ch = row[px] as string;
      if (ch === '.' || x + px >= dst.length) continue;
      dst[x + px] = ch === '_' ? '.' : ch;
    }
  });
  return out.map((r) => r.join('')).join('\n');
}

/** Builds a w×h grid by asking `fn` for each pixel's palette char. */
export function paint(w: number, h: number, fn: (x: number, y: number) => string): string {
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let r = '';
    for (let x = 0; x < w; x++) r += fn(x, y);
    rows.push(r);
  }
  return rows.join('\n');
}

/** The standard chars for one material: o d b l h, plus w for white-hot. */
export function rampPal(r: NeonRamp, white = '#f8f8f8'): Record<string, string> {
  return { o: r.outline, d: r.dark, b: r.base, l: r.light, h: r.hot, w: white };
}
