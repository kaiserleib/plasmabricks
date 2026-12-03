// Cores (bosses): machines with a glowing heart. Each sprite holds one block of
// animation frames per phase tint, so frame = tint * animFrames + anim (the frame
// counts match content/bosses.ts). The housing stays the same across tints; only
// the heart and its lights change hue as the core gets angrier.
import {
  BLUE,
  CHROME,
  CYAN,
  MAGENTA,
  MINT,
  OBSIDIAN,
  PINK,
  STEEL,
  WHITE,
  YELLOW,
  type NeonRamp,
} from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { paint } from './grid';

/** Heart chars per tint, outline → hot. */
const HEART = ['12345', '67890', 'ABCDE'] as const;

function heartPalette(ramps: readonly NeonRamp[]): Record<string, string> {
  const pal: Record<string, string> = {};
  ramps.forEach((r, t) => {
    const ch = HEART[t] as string;
    [r.outline, r.dark, r.base, r.light, r.hot].forEach((c, i) => {
      pal[ch[i] as string] = c;
    });
  });
  return pal;
}

const HOUSING = {
  o: CHROME.outline,
  d: CHROME.dark,
  b: CHROME.base,
  l: CHROME.light,
  h: CHROME.hot,
  z: STEEL.outline,
  s: STEEL.dark,
  S: STEEL.base,
  t: STEEL.light,
  k: OBSIDIAN.outline,
  K: OBSIDIAN.dark,
  w: WHITE,
};

/** All frames: every tint's block of `anims` frames, in order. */
function frames(
  tints: number,
  anims: number,
  w: number,
  h: number,
  fn: (x: number, y: number, heart: string, anim: number) => string,
): string[] {
  const out: string[] = [];
  for (let t = 0; t < tints; t++) {
    for (let a = 0; a < anims; a++) {
      out.push(paint(w, h, (x, y) => fn(x, y, HEART[t] as string, a)));
    }
  }
  return out;
}

/** Chrome with the light at the top-left: `v` runs from -1 (lit) to 1 (shaded). */
function chrome(v: number): string {
  return v < -0.55 ? 'h' : v < -0.15 ? 'l' : v < 0.4 ? 'b' : 'd';
}

// ---------------------------------------------------------------------------
// Sunspot: a striped setting sun in a chrome saucer, with the downdraft grille below.

function sunspot(x: number, y: number, H: string, anim: number): string {
  const nx = (x - 19.5) / 20;
  const ny = (y - 13.5) / 14;
  const se = nx * nx * nx * nx + ny * ny * ny * ny;
  if (se > 1) return '.';
  if (se > 0.74) return 'o';
  const r = Math.hypot(x - 19.5, y - 11.5);
  if (r < 9.6) {
    if (r > 8.6) return H[0] as string;
    // The sun's lower half is cut by dark bands that scroll one pixel per frame.
    if (y >= 12 && (y + anim) % 3 === 0) return 'K';
    if (r < 2.4 && y < 12) return 'w';
    const row = y - 3;
    return H[row < 4 ? 4 : row < 8 ? 3 : row < 13 ? 2 : 1] as string;
  }
  // Grille: glowing slots the downdraft comes out of.
  if (y >= 22 && y <= 24 && x >= 9 && x <= 30) {
    if (x % 3 === 0) return 'o';
    return y === 23 ? (H[anim ? 3 : 2] as string) : 'K';
  }
  // Running lights on the shoulders.
  if ((x === 4 || x === 35) && y >= 9 && y <= 11) return anim ? 'w' : (H[3] as string);
  if ((x === 3 || x === 5 || x === 34 || x === 36) && y === 10) return H[1] as string;
  // Kept mostly mid-chrome: a bright housing would outshine the sun in it.
  if (se > 0.6 && ny < 0 && nx < 0.5) return 'h';
  return chrome(ny * 0.9 + nx * 0.35 + 0.45);
}

defineSprite('core_sunspot', {
  palette: { ...HOUSING, ...heartPalette([YELLOW, PINK]) },
  frames: frames(2, 2, 40, 28, sunspot),
});

// ---------------------------------------------------------------------------
// Undertow: a turbine. Two spiral arms turn inside a chrome ring; a quarter turn of
// arm phase per frame loops in four frames (played backwards for the other spin).

function undertow(x: number, y: number, H: string, anim: number): string {
  const dx = (x - 19.5) / 20;
  const dy = (y - 13.5) / 14;
  const r = Math.hypot(dx, dy);
  if (r > 1) return '.';
  if (r > 0.93) return 'o';
  if (r > 0.72) {
    // Bolts at the four compass points of the ring.
    const bx = Math.abs(Math.abs(x - 19.5) - 16.5) < 1 && Math.abs(y - 13.5) < 1;
    const by = Math.abs(Math.abs(y - 13.5) - 11) < 0.6 && Math.abs(x - 19.5) < 1;
    if (bx || by) return 'o';
    return chrome((dy * 0.9 + dx * 0.45) / r);
  }
  if (r > 0.66) return H[0] as string;
  // Same pixel radius in x and y from here in, so the eye is round.
  const px = x - 19.5;
  const py = y - 13.5;
  const pr = Math.hypot(px, py * 1.25);
  if (pr < 1.8) return 'w';
  if (pr < 3.2) return H[4] as string;
  const s = Math.sin(2 * Math.atan2(py * 1.25, px) - pr * 0.55 - (anim * Math.PI) / 2);
  if (s > 0.55) return H[pr < 7 ? 4 : 3] as string;
  if (s > 0) return H[2] as string;
  return s > -0.6 ? (H[1] as string) : 'K';
}

defineSprite('core_undertow', {
  palette: { ...HOUSING, ...heartPalette([CYAN, BLUE, MAGENTA]) },
  frames: frames(3, 4, 40, 28, undertow),
});

// ---------------------------------------------------------------------------
// Strobe: a lamp between two socket caps. Narrow (24 px) so the outer sockets fit
// the arena. Frame 1 is the flare.

function strobe(x: number, y: number, H: string, anim: number): string {
  const ax = Math.abs(x - 11.5);
  const ay = Math.abs(y - 13.5);
  // Socket caps top and bottom.
  if (ay > 11) {
    if (ax > 6) return '.';
    if (ax > 5 || ay > 13) return 'o';
    return chrome(y < 14 ? -0.6 + ax * 0.15 : 0.1 + ax * 0.1);
  }
  // Octagonal housing.
  const cut = ax + Math.max(0, ay - 6);
  if (cut > 12) return '.';
  if (cut > 11 || ay > 10) return 'o';
  const r = Math.hypot(x - 11.5, y - 13.5);
  if (r < 8.6) {
    if (r > 7.6) return H[0] as string;
    if (anim) {
      // Flare: a bigger white core and four rays.
      if (r < 3.6) return 'w';
      if ((ax < 0.6 || ay < 0.6) && r < 7) return 'w';
      return H[r < 5.4 ? 4 : r < 6.6 ? 3 : 2] as string;
    }
    if (r < 2.2) return 'w';
    return H[r < 3.8 ? 4 : r < 5.4 ? 3 : r < 6.8 ? 2 : 1] as string;
  }
  // Dark glass body with a chrome edge on the lit side.
  if (cut > 10 && x < 12 && y < 14) return 'd';
  return (x + y) % 4 === 0 && anim ? (H[1] as string) : 'K';
}

defineSprite('core_strobe', {
  palette: { ...HOUSING, ...heartPalette([MAGENTA, YELLOW]) },
  frames: frames(2, 2, 24, 28, strobe),
});

// ---------------------------------------------------------------------------
// Mainframe: a steel rack with a glowing screen for a heart, vent slats either side,
// a row of status lights along the top and the downdraft grille along the bottom.

function mainframe(x: number, y: number, H: string, anim: number): string {
  const corner = (x === 0 || x === 39) && (y === 0 || y === 27);
  if (corner) return '.';
  if (x === 0 || x === 39 || y === 0 || y === 27) return 'z';
  // Bevel.
  if (y === 1 || x === 1) return 't';
  if (y === 26 || x === 38) return 's';
  // Status lights: every third pixel, alternating with the frame.
  if (y === 3 && x >= 4 && x <= 35) {
    if (x % 3 !== 1) return 's';
    return ((x - 4) / 3 + anim) % 2 === 0 ? (H[3] as string) : (H[1] as string);
  }
  // The screen.
  const sx = Math.abs(x - 19.5);
  const sy = Math.abs(y - 13.5);
  if (sx < 8 && sy < 7) {
    if (sx > 7 || sy > 6) return 'o';
    const d = Math.max(sx, sy * 1.2);
    // Scanline crawling up the glass.
    if ((y + anim * 2) % 4 === 0 && d > 2.4) return H[1] as string;
    if (d < 1.4) return 'w';
    return H[d < 2.6 ? 4 : d < 4.2 ? 3 : d < 5.8 ? 2 : 1] as string;
  }
  // Side vents: slats with the heart's light behind them.
  if (sy < 6 && sx >= 10 && sx <= 16) {
    if (sx === 10.5 || sx === 15.5) return 'z';
    return y % 2 === 0 ? 'K' : (H[anim ? 2 : 1] as string);
  }
  // Grille.
  if (y >= 22 && y <= 24 && x >= 6 && x <= 33) {
    if (x % 3 === 0) return 'z';
    return y === 23 ? (H[anim ? 3 : 2] as string) : 'K';
  }
  // Rivets.
  if ((x === 3 || x === 36) && (y === 6 || y === 21)) return 't';
  return y < 6 ? 'S' : y > 20 ? 's' : 'S';
}

defineSprite('core_mainframe', {
  palette: { ...HOUSING, ...heartPalette([BLUE, MINT, PINK]) },
  frames: frames(3, 2, 40, 28, mainframe),
});
