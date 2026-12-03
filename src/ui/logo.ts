// Title logo, built from the ui font's glyph bits: "PLASMA" as banded chrome (cyan sky
// over a pink ground, like a mirror at sunset) and "BRICKS" as a hollow neon tube.
// Pure pixel math until `logoCanvases` paints it.
import { FONT_UI, glyphFor } from '../gfx/font';
import { BLUE, CYAN, MAGENTA, PINK, VIOLET, VOID, WHITE } from '../gfx/palette';

export interface Mask {
  w: number;
  h: number;
  /** 1 = lit, row-major. */
  bits: Uint8Array;
}

export interface LogoPixels {
  w: number;
  h: number;
  /** CSS color per pixel, or null for transparent. */
  px: (string | null)[];
}

/** Lit pixels of `str` in the ui font, one glyph cell tall. */
export function textMask(str: string, gap = FONT_UI.spacing): Mask {
  const f = FONT_UI;
  let w = 0;
  for (let i = 0; i < str.length; i++) {
    const g = glyphFor(f, str.charCodeAt(i));
    w += (g ? g.w : f.spaceW) + gap;
  }
  w = Math.max(1, w - gap);
  const h = f.cellH;
  const bits = new Uint8Array(w * h);
  let x = 0;
  for (let i = 0; i < str.length; i++) {
    const g = glyphFor(f, str.charCodeAt(i));
    if (g) {
      for (let j = 0; j < g.bits.length; j += 2) {
        const bx = x + (g.bits[j] as number);
        const by = g.bits[j + 1] as number;
        if (bx < w && by < h) bits[by * w + bx] = 1;
      }
    }
    x += (g ? g.w : f.spaceW) + gap;
  }
  return { w, h, bits };
}

/** Thickens strokes by OR-ing a copy shifted right. */
export function embolden(m: Mask): Mask {
  const w = m.w + 1;
  const bits = new Uint8Array(w * m.h);
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      if (!m.bits[y * m.w + x]) continue;
      bits[y * w + x] = 1;
      bits[y * w + x + 1] = 1;
    }
  }
  return { w, h: m.h, bits };
}

export function scaleMask(m: Mask, sx: number, sy = sx): Mask {
  const w = m.w * sx;
  const h = m.h * sy;
  const bits = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++)
      bits[y * w + x] = m.bits[Math.floor(y / sy) * m.w + Math.floor(x / sx)] as number;
  }
  return { w, h, bits };
}

/** Drops empty rows above and below (the font cell has descender space) and pads all round. */
export function trimPad(m: Mask, pad: number): Mask {
  let top = m.h;
  let bottom = -1;
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      if (m.bits[y * m.w + x]) {
        if (y < top) top = y;
        bottom = y;
        break;
      }
    }
  }
  const faceH = bottom < 0 ? 0 : bottom - top + 1;
  const w = m.w + pad * 2;
  const h = faceH + pad * 2;
  const bits = new Uint8Array(w * h);
  for (let y = 0; y < faceH; y++) {
    for (let x = 0; x < m.w; x++) bits[(y + pad) * w + x + pad] = m.bits[(y + top) * m.w + x] ?? 0;
  }
  return { w, h, bits };
}

/**
 * Chebyshev distance from every pixel to the lettering, capped at `max`: 0 on the
 * lettering, 1 for the first ring outside it, and so on.
 */
export function distanceOut(m: Mask, max: number): Uint8Array {
  const d = new Uint8Array(m.w * m.h).fill(max + 1);
  for (let i = 0; i < d.length; i++) if (m.bits[i]) d[i] = 0;
  for (let ring = 1; ring <= max; ring++) {
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const i = y * m.w + x;
        if ((d[i] as number) <= ring) continue;
        let near = false;
        for (let oy = -1; oy <= 1 && !near; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = x + ox;
            const ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
            if (d[ny * m.w + nx] === ring - 1) {
              near = true;
              break;
            }
          }
        }
        if (near) d[i] = ring;
      }
    }
  }
  return d;
}

export interface ChromeStyle {
  /** Face colors top → bottom, applied in equal horizontal bands. */
  face: readonly string[];
  /** Extrusion colors, nearest the face first; one px each, straight down. */
  extrude: readonly string[];
  /** Rings outside the lettering, nearest first. */
  outline: readonly string[];
}

/** Banded metal lettering with a downward extrusion and outline rings. */
export function chrome(src: Mask, style: ChromeStyle): LogoPixels {
  const ex = style.extrude.length;
  const rings = style.outline.length;
  // Room for the rings all round plus the extrusion below.
  const padded = trimPad(src, rings);
  const faceH = padded.h - rings * 2;
  const w = padded.w;
  const h = padded.h + ex;
  const body: Mask = { w, h, bits: new Uint8Array(w * h) };
  const px: (string | null)[] = new Array<string | null>(w * h).fill(null);
  const bands = style.face.length;
  for (let y = 0; y < padded.h; y++) {
    for (let x = 0; x < w; x++) {
      if (!padded.bits[y * w + x]) continue;
      for (let k = ex; k >= 1; k--) {
        const i = (y + k) * w + x;
        body.bits[i] = 1;
        px[i] = style.extrude[k - 1] as string;
      }
    }
  }
  for (let y = 0; y < padded.h; y++) {
    const band = Math.min(bands - 1, Math.max(0, Math.floor(((y - rings) * bands) / faceH)));
    for (let x = 0; x < w; x++) {
      if (!padded.bits[y * w + x]) continue;
      body.bits[y * w + x] = 1;
      px[y * w + x] = style.face[band] as string;
    }
  }
  const d = distanceOut(body, rings);
  for (let i = 0; i < d.length; i++) {
    const ring = d[i] as number;
    if (ring >= 1 && ring <= rings) px[i] = style.outline[ring - 1] as string;
  }
  return { w, h, px };
}

export interface NeonStyle {
  /** The lit tube: the lettering's own edge pixels. */
  core: string;
  /** Inside the letters. */
  fill: string;
  /** Rings outside the lettering, nearest first: the tube's glow. */
  glow: readonly string[];
}

/** Hollow lettering drawn as a glowing tube around a dark face. */
export function neonTube(src: Mask, style: NeonStyle): LogoPixels {
  const rings = style.glow.length;
  const m = trimPad(src, rings);
  const d = distanceOut(m, rings);
  const px: (string | null)[] = new Array<string | null>(m.w * m.h).fill(null);
  const lit = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < m.w && y < m.h && m.bits[y * m.w + x] === 1;
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      const ring = d[i] as number;
      if (ring === 0) {
        const edge = !lit(x - 1, y) || !lit(x + 1, y) || !lit(x, y - 1) || !lit(x, y + 1);
        px[i] = edge ? style.core : style.fill;
      } else if (ring <= rings) {
        px[i] = style.glow[ring - 1] as string;
      }
    }
  }
  return { w: m.w, h: m.h, px };
}

/** Glyphs get a 2 px gap so emboldening can't fuse neighbours. */
export function logoMask(str: string, sx: number, sy: number): Mask {
  return scaleMask(embolden(textMask(str, 2)), sx, sy);
}

export const LOGO_CHROME: ChromeStyle = {
  face: [
    WHITE,
    CYAN.hot,
    CYAN.light,
    CYAN.base,
    BLUE.base,
    VOID.indigo,
    MAGENTA.dark,
    PINK.base,
    PINK.light,
    PINK.hot,
  ],
  extrude: [VIOLET.dark, VIOLET.outline, VOID.indigo],
  outline: [VOID.void, MAGENTA.dark],
};

export const LOGO_NEON: NeonStyle = {
  core: PINK.hot,
  fill: VOID.void,
  glow: [PINK.base, PINK.dark, PINK.outline],
};

function paint(p: LogoPixels): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = p.w;
  c.height = p.h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  for (let y = 0; y < p.h; y++) {
    let x = 0;
    while (x < p.w) {
      const col = p.px[y * p.w + x];
      let end = x + 1;
      while (end < p.w && p.px[y * p.w + end] === col) end++;
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, end - x, 1);
      }
      x = end;
    }
  }
  return c;
}

export interface Logo {
  plasma: HTMLCanvasElement;
  /** PLASMA's face in white, for the sheen pass. */
  plasmaMask: HTMLCanvasElement;
  bricks: HTMLCanvasElement;
  /** BRICKS' tube in white, for the flicker pass. */
  bricksMask: HTMLCanvasElement;
}

let cached: Logo | null = null;

export function logoCanvases(): Logo {
  if (cached) return cached;
  const plasma = chrome(logoMask('PLASMA', 5, 6), LOGO_CHROME);
  const bricks = neonTube(logoMask('BRICKS', 5, 4), LOGO_NEON);
  const face = new Set(LOGO_CHROME.face);
  cached = {
    plasma: paint(plasma),
    plasmaMask: paint({ ...plasma, px: plasma.px.map((c) => (c && face.has(c) ? WHITE : null)) }),
    bricks: paint(bricks),
    bricksMask: paint({
      ...bricks,
      px: bricks.px.map((c) => (c === LOGO_NEON.core ? WHITE : null)),
    }),
  };
  return cached;
}
