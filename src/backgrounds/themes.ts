import { mulberry32 } from '../engine/rng';
import { Bitmap, css, lum, mixRgb, raw, snap, type RGB } from './bitmap';

export type ThemeId = 'title' | 'zone1' | 'zone2' | 'zone3' | 'zone4';
export const THEME_IDS: readonly ThemeId[] = ['title', 'zone1', 'zone2', 'zone3', 'zone4'];

/** The slice of a 2D context the animated parts use (lets tests pass a recorder). */
export type AnimCtx = Pick<
  CanvasRenderingContext2D,
  'fillStyle' | 'globalAlpha' | 'fillRect' | 'beginPath' | 'moveTo' | 'lineTo' | 'fill'
>;

export interface BuiltTheme {
  readonly w: number;
  readonly h: number;
  /** Static layer, opaque RGBA, w*h*4. */
  readonly pixels: Uint8ClampedArray;
  /** Draws the small moving parts over the static layer. `t` in seconds. No allocation. */
  animate(ctx: AnimCtx, t: number): void;
}

type Rnd = () => number;

// art-direction.md palette.
const VOID = '#0d0221';
const INDIGO = '#261447';
const PURPLE = '#541388';
const PINK = '#ff2a9d';
const MAGENTA = '#d400ff';
const ORANGE = '#ff6c11';
const YELLOW = '#f9c80e';
const MINT = '#3dffb0';
const CYAN = '#2de2e6';
const BLUE = '#3a6bff';
const VIOLET = '#9d4dff';
const CHROME_LIGHT = '#f0f4ff';
const CHROME_MID = '#9aa6c8';

const SILHOUETTE: RGB = [8, 0, 24];

function frac(v: number): number {
  return v - Math.floor(v);
}

function paintStars(bm: Bitmap, rnd: Rnd, count: number, yMax: number): void {
  const hues = [CHROME_LIGHT, CHROME_LIGHT, CYAN, PINK, VIOLET];
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rnd() * bm.w);
    const y = Math.floor(rnd() * rnd() * yMax);
    const hue = hues[Math.floor(rnd() * hues.length)] as string;
    bm.set(x, y, snap(lum(hue, 0.1 + 0.24 * rnd())));
  }
}

/** One CSS color per row, read from column 0 (call while only the sky is painted). */
function skyRows(bm: Bitmap, yMax: number): string[] {
  const rows: string[] = [];
  for (let y = 0; y < yMax; y++) rows.push(css(bm.get(0, y)));
  return rows;
}

function paintSun(
  bm: Bitmap,
  cx: number,
  cy: number,
  r: number,
  clipY: number,
  top: RGB,
  bottom: RGB,
): void {
  const reach = 18;
  for (let y = cy - r - reach; y < Math.min(clipY, cy + r + reach); y++) {
    for (let x = cx - r - reach; x <= cx + r + reach; x++) {
      const d = Math.hypot(x - cx, y - cy) - r;
      if (d > 0 && d < reach) bm.add(x, y, top, 0.3 * (1 - d / reach) ** 2);
    }
  }
  bm.disc(cx, cy, r, clipY, (v) => mixRgb(top, bottom, v));
}

/** The outrun sun's gaps: sky-colored bands sliding down its lower part, thickening as they go. */
function sunStripes(cx: number, cy: number, r: number, clipY: number, rows: readonly string[]) {
  const count = 6;
  const yA = Math.round(cy - r * 0.3);
  const yB = Math.min(cy + r, clipY);
  return (ctx: AnimCtx, t: number): void => {
    for (let k = 0; k < count; k++) {
      const p = frac(k / count + t * 0.035);
      const y0 = yA + Math.floor(p * (yB - yA));
      const th = 1 + ((p * 3.6) | 0);
      for (let y = y0; y < y0 + th && y < yB; y++) {
        const dy = y - cy;
        const hw = Math.floor(Math.sqrt(r * r - dy * dy));
        ctx.fillStyle = rows[y] as string;
        ctx.fillRect(cx - hw, y, hw * 2 + 1, 1);
      }
    }
  };
}

/** Ground below the horizon: a glow fading to black and the grid's converging lines. */
function paintGridFloor(bm: Bitmap, hz: number, glow: RGB, near: RGB): void {
  const h = bm.h;
  bm.vgradient([
    [hz, glow],
    [hz + (h - hz) * 0.4, [10, 2, 26]],
    [h, [4, 0, 12]],
  ]);
  const cx = bm.w / 2;
  const span = h - 1 - hz;
  for (let y = hz + 1; y < h; y++) {
    const t = (y - hz) / span;
    // Lines fade in from the floor's own color, so the crowded vanishing point
    // stays a soft glow instead of a solid wedge.
    const k = Math.pow(t, 0.6);
    const reach = Math.ceil(cx / (34 * t)) + 1;
    for (let i = -reach; i <= reach; i++) {
      const x0 = Math.round(cx + i * 34 * t);
      const next = Math.round(cx + (i * 34 * (y + 1 - hz)) / span);
      // Shallow lines move several px per row: fill the run so they stay connected.
      const x1 = next === x0 ? x0 : next - Math.sign(i);
      const lo = Math.max(0, Math.min(x0, x1));
      const hi = Math.min(bm.w - 1, Math.max(x0, x1));
      for (let x = lo; x <= hi; x++) {
        const c = mixRgb(bm.get(x, y), near, k);
        bm.set(x, y, k > 0.35 ? snap(c) : c);
      }
    }
  }
}

/** The grid's cross lines rolling toward the viewer. */
function gridLines(hz: number, h: number, levels: readonly string[], w: number) {
  const count = 9;
  return (ctx: AnimCtx, t: number): void => {
    for (let k = 0; k < count; k++) {
      const d = frac((k + t * 0.3) / count);
      const y = hz + 1 + Math.floor((h - hz - 1) * d * d * Math.sqrt(d));
      ctx.fillStyle = levels[Math.min(levels.length - 1, (d * levels.length) | 0)] as string;
      ctx.fillRect(0, y, w, 1);
    }
  };
}

function gridLevels(far: RGB, near: RGB): string[] {
  return [0, 0.3, 0.65, 1].map((t) => css(mixRgb(far, near, t)));
}

// ---------------------------------------------------------------- title

function buildTitle(w: number, h: number): BuiltTheme {
  const bm = new Bitmap(w, h);
  const rnd = mulberry32(7);
  const hz = Math.round(h * 0.64);
  bm.vgradient([
    [0, raw(VOID)],
    [hz * 0.45, raw(INDIGO)],
    [hz * 0.8, lum(BLUE, 0.2)],
    [hz, lum(VIOLET, 0.3)],
  ]);
  paintStars(bm, rnd, 90, hz);
  const twinkles = 14;
  const tx = new Int16Array(twinkles);
  const ty = new Int16Array(twinkles);
  for (let i = 0; i < twinkles; i++) {
    tx[i] = Math.floor(rnd() * w);
    ty[i] = Math.floor(rnd() * hz * 0.6);
  }
  const rows = skyRows(bm, hz);

  const cx = w / 2;
  const sunR = 62;
  paintSun(bm, cx, hz, sunR, hz, lum(PINK, 0.35), lum(MAGENTA, 0.3));

  // Wireframe ridges, tall at the sides and low in the middle so the sun shows.
  const fill = snap([12, 4, 32]);
  const edge = snap(lum(CYAN, 0.3));
  const facet = snap(lum(BLUE, 0.16));
  let px = -6;
  let py = hz - 50;
  let peak = false;
  while (px < w) {
    const nx = px + 6 + Math.floor(rnd() * 9);
    // Nothing rises in front of the sun, so its moving stripes never paint over a ridge.
    const env = 70 * Math.pow(Math.max(0, Math.abs(nx - cx) - sunR - 4) / (cx - sunR - 4), 0.8);
    peak = !peak;
    const ny = Math.round(hz - env * (peak ? 0.6 + 0.4 * rnd() : 0.3 + 0.25 * rnd()));
    for (let x = px; x <= nx; x++) {
      const top = Math.round(py + ((ny - py) * (x - px)) / (nx - px));
      for (let y = top; y < hz; y++) bm.set(x, y, fill);
    }
    if (peak) bm.line(nx, ny, nx + Math.round((rnd() - 0.5) * 16), hz, facet);
    bm.line(px, py, nx, ny, edge);
    px = nx;
    py = ny;
  }

  const far = snap(lum(CYAN, 0.14));
  const near = snap(lum(CYAN, 0.3));
  paintGridFloor(bm, hz, far, near);
  bm.rect(0, hz, w, 1, snap(lum(CYAN, 0.35)));

  const stripes = sunStripes(cx, hz, sunR, hz, rows);
  const lines = gridLines(hz, h, gridLevels(far, near), w);
  const twinkle = css(lum(CHROME_LIGHT, 0.35));
  return {
    w,
    h,
    pixels: bm.toRGBA(),
    animate(ctx, t) {
      stripes(ctx, t);
      lines(ctx, t);
      ctx.fillStyle = twinkle;
      for (let i = 0; i < twinkles; i++) {
        if (Math.sin(t * 1.7 + i * 2.4) > 0.55)
          ctx.fillRect(tx[i] as number, ty[i] as number, 1, 1);
      }
    },
  };
}

// ---------------------------------------------------------------- zone 1: sun over grid

function buildZone1(w: number, h: number): BuiltTheme {
  const bm = new Bitmap(w, h);
  const rnd = mulberry32(101);
  const hz = Math.round(h * 0.6);
  bm.vgradient([
    [0, raw(VOID)],
    [hz * 0.4, raw(INDIGO)],
    [hz * 0.8, lum(MAGENTA, 0.2)],
    [hz, lum(PINK, 0.3)],
  ]);
  paintStars(bm, rnd, 50, hz * 0.7);
  const rows = skyRows(bm, hz);

  const cx = w / 2;
  const sunR = 46;
  const cy = hz - 36;
  paintSun(bm, cx, cy, sunR, hz, lum(YELLOW, 0.35), lum(PINK, 0.33));

  const far = snap(lum(MAGENTA, 0.18));
  const near = snap(lum(PINK, 0.3));
  paintGridFloor(bm, hz, far, near);
  bm.rect(0, hz, w, 1, snap(lum(PINK, 0.35)));

  const stripes = sunStripes(cx, cy, sunR, hz, rows);
  const lines = gridLines(hz, h, gridLevels(far, near), w);
  return {
    w,
    h,
    pixels: bm.toRGBA(),
    animate(ctx, t) {
      stripes(ctx, t);
      lines(ctx, t);
    },
  };
}

// ---------------------------------------------------------------- zone 2: water and palms

function paintPalm(
  bm: Bitmap,
  rnd: Rnd,
  baseX: number,
  baseY: number,
  topX: number,
  topY: number,
  scale: number,
): void {
  const chrome = snap(lum(CHROME_MID, 0.2));
  const shine = snap(lum(CHROME_LIGHT, 0.33));
  // Trunk: a bowed curve, chrome-lit along its left edge.
  const ctrlX = baseX;
  const ctrlY = topY + (baseY - topY) * 0.35;
  const steps = Math.ceil(Math.abs(baseY - topY) * 1.5);
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const a = (1 - s) * (1 - s);
    const b = 2 * s * (1 - s);
    const x = Math.round(a * baseX + b * ctrlX + s * s * topX);
    const y = Math.round(a * baseY + b * ctrlY + s * s * topY);
    const tw = Math.max(2, Math.round((5 - 2.5 * s) * scale));
    bm.rect(x, y, tw, 1, SILHOUETTE);
    if (y % 7 !== 0) {
      bm.set(x, y, chrome);
      if (y % 7 === 3) bm.set(x + 1, y, shine);
    }
  }
  // Fronds: drooping spines hung with leaflets; the spines catch the chrome light.
  const angles = [-178, -152, -126, -102, -78, -54, -28, -2];
  const cxp = topX + Math.round(1.5 * scale);
  for (let pass = 0; pass < 2; pass++) {
    for (let f = 0; f < angles.length; f++) {
      const ang = (((angles[f] as number) + ((f * 37) % 9) - 4) * Math.PI) / 180;
      const len = (34 + ((f * 53) % 13)) * scale;
      const droop = len * (0.55 + 0.35 * Math.abs(Math.cos(ang)));
      const n = Math.ceil(len * 1.6);
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const x = cxp + Math.cos(ang) * len * s;
        const y = topY + Math.sin(ang) * len * s + droop * s * s;
        if (pass === 0) {
          const leaf = (1.5 + 9 * Math.sin(Math.PI * Math.min(1, s * 1.15))) * scale;
          bm.line(x, y, x + Math.cos(ang) * leaf * 0.5, y + leaf, SILHOUETTE);
        } else {
          bm.set(Math.round(x), Math.round(y), s > 0.25 && s < 0.7 ? shine : chrome);
        }
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    const ox = cxp - 3 + i * 3 + Math.floor(rnd() * 2);
    bm.rect(ox, topY + 2 + (i & 1), 3, 3, SILHOUETTE);
    bm.set(ox, topY + 2 + (i & 1), chrome);
  }
}

function buildZone2(w: number, h: number): BuiltTheme {
  const bm = new Bitmap(w, h);
  const rnd = mulberry32(202);
  const hz = Math.round(h * 0.56);
  bm.vgradient([
    [0, raw(VOID)],
    [hz * 0.4, raw(INDIGO)],
    [hz * 0.78, lum(VIOLET, 0.24)],
    [hz, lum(PINK, 0.33)],
  ]);
  paintStars(bm, rnd, 60, hz * 0.7);

  const sunX = 146;
  const sunR = 30;
  paintSun(bm, sunX, hz, sunR, hz, lum(YELLOW, 0.35), lum(ORANGE, 0.35));

  bm.vgradient([
    [hz, lum(VIOLET, 0.24)],
    [hz + 36, lum(BLUE, 0.15)],
    [h, [0, 4, 20]],
  ]);
  bm.rect(0, hz, w, 1, snap(lum(CYAN, 0.3)));
  // The sun's broken reflection.
  const reflect = lum(ORANGE, 0.3);
  for (let y = hz + 2; y < hz + 110 && y < h; y += 2 + Math.floor(rnd() * 2)) {
    const k = 1 - (y - hz) / 110;
    const half = Math.round(sunR * (0.35 + 0.65 * k) * (0.5 + 0.5 * rnd()));
    const c = snap(mixRgb([0, 4, 20], reflect, k));
    bm.rect(sunX - half + Math.floor((rnd() - 0.5) * 6), y, half * 2, 1, c);
  }

  paintPalm(bm, rnd, -6, Math.round(h * 0.86), 6, Math.round(h * 0.47), 0.7);
  paintPalm(bm, rnd, 16, h + 8, 50, Math.round(h * 0.3), 1.15);
  paintPalm(bm, rnd, 232, h + 8, 198, Math.round(h * 0.4), 0.95);

  const glints = 30;
  const gx = new Int16Array(glints);
  const gy = new Int16Array(glints);
  const gw = new Int16Array(glints);
  const gPhase = new Float32Array(glints);
  const gRate = new Float32Array(glints);
  const gColor = new Uint8Array(glints);
  for (let i = 0; i < glints; i++) {
    const depth = Math.pow(rnd(), 1.4);
    gy[i] = hz + 3 + Math.floor(depth * (h - hz - 6));
    gw[i] = 2 + Math.round(depth * 9);
    const underSun = i < 10;
    gx[i] = underSun
      ? sunX - 14 + Math.floor(rnd() * 28) - (gw[i] as number) / 2
      : Math.floor(rnd() * w);
    gPhase[i] = rnd() * 6.28;
    gRate[i] = 0.7 + rnd() * 1.3;
    gColor[i] = underSun ? 0 : 1 + Math.floor(rnd() * 2);
  }
  const glintCss = [css(lum(YELLOW, 0.35)), css(lum(CYAN, 0.3)), css(lum(PINK, 0.3))];
  return {
    w,
    h,
    pixels: bm.toRGBA(),
    animate(ctx, t) {
      for (let i = 0; i < glints; i++) {
        const ph = gPhase[i] as number;
        if (Math.sin(t * (gRate[i] as number) + ph) < 0.25) continue;
        ctx.fillStyle = glintCss[gColor[i] as number] as string;
        const x = (gx[i] as number) + Math.round(Math.sin(t * 0.4 + ph) * 3);
        ctx.fillRect(x, gy[i] as number, gw[i] as number, 1);
      }
    },
  };
}

// ---------------------------------------------------------------- zone 3: skyline and lasers

function buildZone3(w: number, h: number): BuiltTheme {
  const bm = new Bitmap(w, h);
  const rnd = mulberry32(303);
  bm.vgradient([
    [0, raw(VOID)],
    [h * 0.3, raw(INDIGO)],
    [h * 0.58, lum(MAGENTA, 0.2)],
    [h * 0.8, lum(ORANGE, 0.27)],
    [h, lum(ORANGE, 0.27)],
  ]);
  paintStars(bm, rnd, 50, h * 0.4);

  const farFill = snap([32, 8, 56]);
  const farWin = snap(lum(VIOLET, 0.2));
  for (let x = -4; x < w;) {
    const bw = 10 + Math.floor(rnd() * 15);
    const bh = Math.round(h * (0.3 + 0.3 * rnd()));
    bm.rect(x, h - bh, bw, bh, farFill);
    if (rnd() < 0.35) bm.rect(x + (bw >> 1), h - bh - 6 - Math.floor(rnd() * 12), 1, 20, farFill);
    for (let wy = h - bh + 3; wy < h; wy += 4)
      for (let wx = x + 2; wx < x + bw - 1; wx += 3) if (rnd() < 0.1) bm.set(wx, wy, farWin);
    x += bw + (rnd() < 0.3 ? Math.floor(rnd() * 4) : 0);
  }

  const emitters = 3;
  const ex = new Int16Array(emitters);
  const ey = new Int16Array(emitters).fill(h);
  const maxBeacons = 6;
  let beacons = 0;
  const bx = new Int16Array(maxBeacons);
  const by = new Int16Array(maxBeacons);
  const rim = snap(lum(VIOLET, 0.16));
  const winHues = [
    snap(lum(YELLOW, 0.3)),
    snap(lum(CYAN, 0.3)),
    snap(lum(PINK, 0.3)),
    snap(lum(YELLOW, 0.18)),
  ];
  for (let x = -6; x < w;) {
    const bw = 16 + Math.floor(rnd() * 21);
    const bh = Math.round(h * (0.12 + 0.3 * rnd()));
    const top = h - bh;
    bm.rect(x, top, bw, bh, SILHOUETTE);
    bm.rect(x, top, 1, bh, rim);
    bm.rect(x, top, bw, 1, rim);
    const hue = winHues[Math.floor(rnd() * winHues.length)] as RGB;
    for (let wy = top + 4; wy < h - 2; wy += 6)
      for (let wx = x + 3; wx < x + bw - 3; wx += 5) if (rnd() < 0.16) bm.rect(wx, wy, 2, 2, hue);
    const mid = x + (bw >> 1);
    if (rnd() < 0.45 && beacons < maxBeacons && mid > 2 && mid < w - 2) {
      const mast = 6 + Math.floor(rnd() * 9);
      bm.rect(mid, top - mast, 1, mast, SILHOUETTE);
      bx[beacons] = mid;
      by[beacons] = top - mast - 1;
      beacons++;
    }
    // Each third of the screen gets one laser, on its tallest near roof.
    const third = Math.min(emitters - 1, Math.max(0, Math.floor((mid / w) * emitters)));
    if (mid > 3 && mid < w - 3 && top < (ey[third] as number)) {
      ex[third] = mid;
      ey[third] = top;
    }
    x += bw + Math.floor(rnd() * 3);
  }

  const beamCss = [css(lum(MINT, 0.35)), css(lum(PINK, 0.35)), css(lum(CYAN, 0.35))];
  const beaconCss = css(lum(PINK, 0.35));
  const reach = h * 1.3;
  const spread = 0.007;
  return {
    w,
    h,
    pixels: bm.toRGBA(),
    animate(ctx, t) {
      ctx.globalAlpha = 0.45;
      for (let e = 0; e < emitters; e++) {
        const x0 = (ex[e] as number) + 0.5;
        const y0 = ey[e] as number;
        const sweep = Math.sin(t * (0.33 + e * 0.09) + e * 2.1) * 0.55;
        ctx.fillStyle = beamCss[e] as string;
        ctx.beginPath();
        for (let j = 0; j < 4; j++) {
          const a = -Math.PI / 2 + sweep + (j - 1.5) * 0.11;
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + Math.cos(a - spread) * reach, y0 + Math.sin(a - spread) * reach);
          ctx.lineTo(x0 + Math.cos(a + spread) * reach, y0 + Math.sin(a + spread) * reach);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = beaconCss;
      for (let i = 0; i < beacons; i++) {
        if (frac(t * 0.8 + i * 0.37) < 0.5) ctx.fillRect(bx[i] as number, by[i] as number, 1, 1);
      }
    },
  };
}

// ---------------------------------------------------------------- zone 4: circuit

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

function buildZone4(w: number, h: number): BuiltTheme {
  const bm = new Bitmap(w, h);
  const rnd = mulberry32(404);
  bm.vgradient([
    [0, [6, 2, 20]],
    [h * 0.5, [16, 6, 40]],
    [h, [6, 2, 20]],
  ]);
  const pitch = 8;
  const cols = Math.floor(w / pitch);
  const rowsN = Math.floor(h / pitch);
  const nodeX = (c: number) => c * pitch + 4;
  const nodeY = (r: number) => r * pitch + 4;
  const dot = snap([24, 16, 56]);
  for (let r = 0; r < rowsN; r++) for (let c = 0; c < cols; c++) bm.set(nodeX(c), nodeY(r), dot);

  const used = new Uint8Array(cols * rowsN);
  // Chips: dark packages with pins.
  const chipFill = snap([16, 8, 40]);
  const chipEdge = snap(lum(VIOLET, 0.24));
  const pin = snap(lum(CHROME_MID, 0.2));
  for (let i = 0; i < 5; i++) {
    const cw = 3 + Math.floor(rnd() * 3);
    const ch = 2 + Math.floor(rnd() * 3);
    const c0 = 1 + Math.floor(rnd() * (cols - cw - 2));
    const r0 = 1 + Math.floor(((i + rnd()) / 5) * (rowsN - ch - 2));
    for (let r = r0; r <= r0 + ch; r++) for (let c = c0; c <= c0 + cw; c++) used[c + r * cols] = 1;
    const x = nodeX(c0) - 2;
    const y = nodeY(r0) - 2;
    const pw = cw * pitch + 5;
    const ph = ch * pitch + 5;
    for (let c = c0; c <= c0 + cw; c++) {
      bm.rect(nodeX(c), y - 2, 1, 2, pin);
      bm.rect(nodeX(c), y + ph, 1, 2, pin);
    }
    bm.rect(x, y, pw, ph, chipEdge);
    bm.rect(x + 1, y + 1, pw - 2, ph - 2, chipFill);
    bm.rect(x + 3, y + 3, 2, 2, snap(lum(MINT, 0.3)));
  }

  const traceHues = [
    snap(lum(PURPLE, 0.35)),
    snap(lum(VIOLET, 0.3)),
    snap(lum(BLUE, 0.28)),
    snap(lum(MINT, 0.2)),
  ];
  const padHue = snap(lum(MINT, 0.3));
  const ptsX: number[] = [];
  const ptsY: number[] = [];
  const starts: number[] = [];
  const lengths: number[] = [];
  for (let attempt = 0; attempt < 140 && starts.length < 44; attempt++) {
    let c = Math.floor(rnd() * cols);
    let r = Math.floor(rnd() * rowsN);
    if (used[c + r * cols]) continue;
    used[c + r * cols] = 1;
    const start = ptsX.length;
    let dir = Math.floor(rnd() * 4) * 2;
    ptsX.push(nodeX(c));
    ptsY.push(nodeY(r));
    const segs = 3 + Math.floor(rnd() * 5);
    walk: for (let s = 0; s < segs; s++) {
      const cells = 2 + Math.floor(rnd() * 5);
      for (let k = 0; k < cells; k++) {
        const [dx, dy] = DIRS[dir] as readonly [number, number];
        const nc = c + dx;
        const nr = r + dy;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rowsN || used[nc + nr * cols]) break walk;
        used[nc + nr * cols] = 1;
        for (let p = 1; p <= pitch; p++) {
          ptsX.push(nodeX(c) + dx * p);
          ptsY.push(nodeY(r) + dy * p);
        }
        c = nc;
        r = nr;
      }
      dir = (dir + (rnd() < 0.5 ? 1 : 7)) % 8;
    }
    const len = ptsX.length - start;
    if (len < pitch * 2) {
      ptsX.length = start;
      ptsY.length = start;
      continue;
    }
    const hue = traceHues[Math.floor(rnd() * traceHues.length)] as RGB;
    for (let i = start; i < start + len; i++) bm.set(ptsX[i] as number, ptsY[i] as number, hue);
    for (const i of [start, start + len - 1]) {
      bm.rect((ptsX[i] as number) - 1, (ptsY[i] as number) - 1, 3, 3, padHue);
      bm.set(ptsX[i] as number, ptsY[i] as number, [4, 0, 12]);
    }
    starts.push(start);
    lengths.push(len);
  }

  const px = Int16Array.from(ptsX);
  const py = Int16Array.from(ptsY);
  const pulses = Math.min(20, starts.length);
  const pStart = new Int32Array(pulses);
  const pLen = new Int32Array(pulses);
  const pSpeed = new Float32Array(pulses);
  const pPhase = new Float32Array(pulses);
  const pGap = new Float32Array(pulses);
  const pHue = new Uint8Array(pulses);
  // Longest traces carry the pulses.
  const order = starts
    .map((_, i) => i)
    .sort((a, b) => (lengths[b] as number) - (lengths[a] as number));
  for (let i = 0; i < pulses; i++) {
    const tr = order[i] as number;
    pStart[i] = starts[tr] as number;
    pLen[i] = lengths[tr] as number;
    pSpeed[i] = 28 + rnd() * 40;
    pPhase[i] = rnd() * 400;
    pGap[i] = 50 + rnd() * 160;
    pHue[i] = Math.floor(rnd() * 3);
  }
  const headCss = [css(lum(CYAN, 0.35)), css(lum(MINT, 0.35)), css(lum(PINK, 0.35))];
  const tailCss = [css(lum(CYAN, 0.2)), css(lum(MINT, 0.2)), css(lum(PINK, 0.2))];
  return {
    w,
    h,
    pixels: bm.toRGBA(),
    animate(ctx, t) {
      for (let i = 0; i < pulses; i++) {
        const len = pLen[i] as number;
        const pos =
          (t * (pSpeed[i] as number) + (pPhase[i] as number)) % (len + (pGap[i] as number));
        if (pos >= len) continue;
        const start = pStart[i] as number;
        const at = start + (pos | 0);
        const hue = pHue[i] as number;
        ctx.fillStyle = tailCss[hue] as string;
        for (let k = 2; k <= 8; k += 2) {
          if (at - k >= start) ctx.fillRect(px[at - k] as number, py[at - k] as number, 1, 1);
        }
        ctx.fillRect((px[at] as number) - 1, (py[at] as number) - 1, 3, 3);
        ctx.fillStyle = headCss[hue] as string;
        ctx.fillRect(px[at] as number, py[at] as number, 1, 1);
      }
    },
  };
}

const BUILDERS: Readonly<Record<ThemeId, (w: number, h: number) => BuiltTheme>> = {
  title: buildTitle,
  zone1: buildZone1,
  zone2: buildZone2,
  zone3: buildZone3,
  zone4: buildZone4,
};

/** Unknown ids fall back to zone1. */
export function resolveThemeId(id: string | undefined | null): ThemeId {
  return id != null && Object.hasOwn(BUILDERS, id) ? (id as ThemeId) : 'zone1';
}

/** Paints a theme's static layer and prepares its animation. Pure: needs no DOM. */
export function buildTheme(id: ThemeId, w: number, h: number): BuiltTheme {
  return BUILDERS[id](w, h);
}
