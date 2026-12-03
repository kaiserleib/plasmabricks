// Build-time pixel buffer for the static part of a background. Painting happens in
// float RGB so gradients stay smooth; `toRGBA` dithers down to 5 bits per channel
// (the SNES look) and enforces the dimness cap. Nothing here needs a DOM.

export type RGB = readonly [number, number, number];

/** Backgrounds stay under 35% brightness so plasma and bricks own the screen. */
export const MAX_LEVEL = 88;
const MAX_FRACTION = MAX_LEVEL / 255;

function parse(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A palette color as is (for the already dark ones), capped. */
export function raw(hex: string): RGB {
  const [r, g, b] = parse(hex);
  const m = Math.max(r, g, b, MAX_LEVEL);
  const k = MAX_LEVEL / m;
  return [r * k, g * k, b * k];
}

/** A palette hue at brightness `level` (0..0.35 of full, measured on its strongest channel). */
export function lum(hex: string, level: number): RGB {
  const [r, g, b] = parse(hex);
  const k = (Math.min(level, MAX_FRACTION) * 255) / Math.max(r, g, b, 1);
  return [r * k, g * k, b * k];
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function q(v: number): number {
  const c = Math.round(v / 8) * 8;
  return c < 0 ? 0 : c > MAX_LEVEL ? MAX_LEVEL : c;
}

/** Snapped to 5 bits per channel, so `toRGBA` leaves it undithered (crisp lines). */
export function snap(c: RGB): RGB {
  return [q(c[0]), q(c[1]), q(c[2])];
}

/** CSS color for the per-frame animated parts: quantized and capped like the bitmap. */
export function css(c: RGB): string {
  const h = (v: number) => q(v).toString(16).padStart(2, '0');
  return `#${h(c[0])}${h(c[1])}${h(c[2])}`;
}

export type GradientStop = readonly [y: number, color: RGB];

// 4×4 Bayer matrix.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export class Bitmap {
  readonly px: Float32Array;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Float32Array(w * h * 3);
  }

  set(x: number, y: number, c: RGB): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (x + y * this.w) * 3;
    this.px[o] = c[0];
    this.px[o + 1] = c[1];
    this.px[o + 2] = c[2];
  }

  /** Adds light (`k` scales the color). */
  add(x: number, y: number, c: RGB, k = 1): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (x + y * this.w) * 3;
    this.px[o] = (this.px[o] as number) + c[0] * k;
    this.px[o + 1] = (this.px[o + 1] as number) + c[1] * k;
    this.px[o + 2] = (this.px[o + 2] as number) + c[2] * k;
  }

  get(x: number, y: number): RGB {
    const o = (x + y * this.w) * 3;
    return [this.px[o] as number, this.px[o + 1] as number, this.px[o + 2] as number];
  }

  rect(x: number, y: number, w: number, h: number, c: RGB): void {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }

  /** Bresenham line; the color runs from `c0` to `c1` along it. */
  line(x0: number, y0: number, x1: number, y1: number, c0: RGB, c1: RGB = c0): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    const steps = Math.max(dx, dy);
    let err = dx - dy;
    let x = x0;
    let y = y0;
    for (let i = 0; i <= steps; i++) {
      this.set(x, y, c0 === c1 ? c0 : snap(mixRgb(c0, c1, steps === 0 ? 0 : i / steps)));
      const e2 = err * 2;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }
  }

  /** Full-width vertical gradient through `stops` (ascending y). */
  vgradient(stops: readonly GradientStop[]): void {
    const first = stops[0] as GradientStop;
    const last = stops[stops.length - 1] as GradientStop;
    for (let y = Math.max(0, first[0]); y < Math.min(this.h, last[0]); y++) {
      let i = 0;
      while (i < stops.length - 2 && y >= (stops[i + 1] as GradientStop)[0]) i++;
      const a = stops[i] as GradientStop;
      const b = stops[i + 1] as GradientStop;
      const c = mixRgb(a[1], b[1], (y - a[0]) / Math.max(1, b[0] - a[0]));
      for (let x = 0; x < this.w; x++) this.set(x, y, c);
    }
  }

  /** Filled circle clipped to y < `clipY`; `colorAt(v)` gets 0 at the top row, 1 at the bottom. */
  disc(cx: number, cy: number, r: number, clipY: number, colorAt: (v: number) => RGB): void {
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y >= clipY) break;
      const hw = Math.floor(Math.sqrt(r * r - dy * dy));
      const c = colorAt((dy + r) / (2 * r));
      for (let x = cx - hw; x <= cx + hw; x++) this.set(x, y, c);
    }
  }

  /** Ordered-dithered, 5 bits per channel, capped at MAX_LEVEL, opaque. */
  toRGBA(): Uint8ClampedArray {
    const out = new Uint8ClampedArray(this.w * this.h * 4);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const thr = (((BAYER[(x & 3) + (y & 3) * 4] as number) + 0.5) / 16) * 8;
        const i = (x + y * this.w) * 3;
        const o = (x + y * this.w) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const v = Math.min(MAX_LEVEL, Math.max(0, this.px[i + ch] as number));
          out[o + ch] = Math.min(MAX_LEVEL, Math.floor((v + thr) / 8) * 8);
        }
        out[o + 3] = 255;
      }
    }
    return out;
  }
}
