// SNES BGR555: 5 bits per channel, so every channel is a multiple of 8 (0..248).
// Neon ramps run outline → dark → base → light → hot with the light source at the top-left.
// The outline is a dark shade of the ramp's own hue (never black) so the object reads as glowing.

function q(v: number): number {
  const c = Math.round(v / 8) * 8;
  return c < 0 ? 0 : c > 248 ? 248 : c;
}

/** One channel quantized to BGR555 (a multiple of 8 in 0..248), for code that works in numbers. */
export const snesChannel = q;

function hex2(v: number): string {
  return v.toString(16).padStart(2, '0');
}

/** Quantizes to 15-bit color: `snes('#2244a3')` or `snes(34, 68, 163)` → `'#2040a0'`. */
export function snes(hexOrR: string | number, g?: number, b?: number): string {
  let r: number;
  if (typeof hexOrR === 'string') {
    const m = /^#?([0-9a-f]{6})$/i.exec(hexOrR.trim());
    if (!m) throw new Error(`snes(): bad color "${hexOrR}"`);
    const n = parseInt(m[1] as string, 16);
    r = (n >> 16) & 255;
    g = (n >> 8) & 255;
    b = n & 255;
  } else {
    r = hexOrR;
  }
  return `#${hex2(q(r))}${hex2(q(g ?? 0))}${hex2(q(b ?? 0))}`;
}

/** True if `hex` is `#rrggbb` with every channel a multiple of 8. */
export function isSnesColor(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1] as string, 16);
  return ((n >> 16) & 7) === 0 && ((n >> 8) & 7) === 0 && (n & 7) === 0;
}

/** Linear blend of two colors, re-quantized. For building in-between ramp steps and gradients. */
export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const ch = (s: number) => ((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t;
  return snes(ch(16), ch(8), ch(0));
}

type Ramp = Readonly<Record<string, string>>;

function ramp<T extends Record<string, string>>(r: T): Readonly<T> {
  const out: Record<string, string> = {};
  for (const k in r) out[k] = snes(r[k] as string);
  return Object.freeze(out) as Readonly<T>;
}

/** Default sprite outline: a near-black violet, never pure black. */
export const OUTLINE = snes('#100818');
export const WHITE = snes('#f8f8f8');
export const BLACK = snes('#000000');
export const TRANSPARENT = 'transparent';

/** Key layout shared by every material ramp, so one sprite grid can be re-skinned by swapping ramps. */
export type NeonRamp = Readonly<{
  outline: string;
  dark: string;
  base: string;
  light: string;
  hot: string;
}>;

function neon(outline: string, dark: string, base: string, light: string, hot: string): NeonRamp {
  return ramp({ outline, dark, base, light, hot });
}

// The six brick colors, in BRICKS order.
export const PINK = neon('#58083c', '#b01070', '#ff2a9d', '#ff80c8', '#ffd0ec');
export const ORANGE = neon('#581808', '#b84008', '#ff6c11', '#ffa858', '#ffe0b0');
export const YELLOW = neon('#583800', '#b88800', '#f9c80e', '#ffe870', '#fff8c8');
export const MINT = neon('#064830', '#10a068', '#3dffb0', '#98ffd8', '#e0fff0');
export const CYAN = neon('#063c58', '#1090b0', '#2de2e6', '#90f4f8', '#e0ffff');
export const VIOLET = neon('#281060', '#6028b8', '#9d4dff', '#c498ff', '#ecdcff');

// Accent neons (capsules, devices, effects).
export const MAGENTA = neon('#40085c', '#8800b0', '#d400ff', '#e878ff', '#f8d0ff');
export const BLUE = neon('#0c1860', '#1c38b0', '#3a6bff', '#88a8ff', '#d8e0ff');

/** Polished metal: paddle body, chrome bricks, device housings. */
export const CHROME = neon('#20244c', '#4a5078', '#9aa6c8', '#ccd4ec', '#f0f4ff');
/** Dull, unlit metal for indestructible bricks. */
export const STEEL = neon('#18182c', '#343850', '#585e78', '#8088a0', '#b0b8c8');
/** Black glass with a violet sheen. */
export const OBSIDIAN = neon('#080410', '#1a1030', '#30205c', '#6040a8', '#b890ff');

/** Background darks. Backgrounds stay under ~35% brightness so plasma and bricks pop. */
export const VOID = ramp({
  void: '#0d0221',
  indigo: '#261447',
  grid: '#541388',
  haze: '#8a2ab0',
});

/** Sunset gradient for suns, logos and score popups, top to bottom. */
export const SUNSET = ramp({
  yellow: '#f9c80e',
  amber: '#ffa010',
  orange: '#ff6c11',
  coral: '#ff4860',
  pink: '#ff2a9d',
  magenta: '#d400ff',
});

/** The flat base neons by name, for code that just needs "the cyan". */
export const NEON = ramp({
  pink: '#ff2a9d',
  magenta: '#d400ff',
  orange: '#ff6c11',
  yellow: '#f9c80e',
  mint: '#3dffb0',
  cyan: '#2de2e6',
  blue: '#3a6bff',
  violet: '#9d4dff',
  white: '#ffffff',
});

/** Brick id (content/bricks.ts) → ramp, for shards and tinted effects. */
export const BRICK_RAMPS: Readonly<Record<string, NeonRamp>> = {
  pink: PINK,
  orange: ORANGE,
  yellow: YELLOW,
  mint: MINT,
  cyan: CYAN,
  violet: VIOLET,
  chrome: CHROME,
  obsidian: OBSIDIAN,
  steel: STEEL,
  cell: CYAN,
  bomb: ORANGE,
  prism: CHROME,
  cache: YELLOW,
};

/** Menu windows and HUD: indigo glass, chrome border, pink/cyan accents. */
export const UI = ramp({
  windowTop: '#541388',
  windowBottom: '#0d0221',
  border: '#f0f4ff',
  borderOuter: '#9d4dff',
  borderShade: '#261447',
  text: '#f8f8f8',
  textDim: '#9aa6c8',
  textGold: '#f9c80e',
  textDebug: '#3dffb0',
  textPink: '#ff2a9d',
  textCyan: '#2de2e6',
  cursor: '#f8f8f8',
  select: '#ff2a9d',
  barBack: '#180830',
  barFill: '#2de2e6',
  barHigh: '#b0f8f8',
  barWarn: '#ff2a9d',
  shadow: '#000000',
});

/** Every named ramp, for the gallery and the quantization test. Append new ramps here. */
export const RAMPS: Readonly<Record<string, Ramp>> = {
  PINK,
  ORANGE,
  YELLOW,
  MINT,
  CYAN,
  VIOLET,
  MAGENTA,
  BLUE,
  CHROME,
  STEEL,
  OBSIDIAN,
  VOID,
  SUNSET,
  NEON,
  UI,
  MISC: { OUTLINE, WHITE, BLACK },
};
