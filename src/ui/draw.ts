import { drawText, getFont, measure } from '../gfx/font';
import { CYAN, PINK, UI, VIOLET, VOID, WHITE, YELLOW, type NeonRamp } from '../gfx/palette';
import type { Renderer } from '../gfx/renderer';
import { getCompiled } from '../gfx/spriteCache';
import type { MenuItem } from './menu';

export const TEXT = UI.text;
export const DIM = UI.textDim;
export const GOLD = UI.textGold;
export const ITEM = CYAN.light;

/** Darkens everything drawn so far (overlays over a frozen scene). */
export function dim(r: Renderer, alpha = 0.6): void {
  const ctx = r.ctx;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = VOID.void;
  ctx.fillRect(0, 0, r.width, r.height);
  ctx.globalAlpha = 1;
}

/**
 * Overlay window: dark glass with a two-tone neon border and pixel-cut corners.
 * (x, y, w, h) is the outer box.
 */
export function drawPanel(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: NeonRamp = VIOLET,
): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const ctx = r.ctx;
  ctx.globalAlpha = 0.9;
  r.rect(x + 2, y + 2, w - 4, h - 4, VOID.void);
  ctx.globalAlpha = 0.5;
  // A lighter band under the top edge, like light catching the glass.
  r.rect(x + 2, y + 2, w - 4, 10, VOID.indigo);
  r.rect(x + 2, y + 12, w - 4, 6, VOID.indigo);
  ctx.globalAlpha = 1;
  const edge = (inset: number, color: string): void => {
    const x0 = x + inset;
    const y0 = y + inset;
    const ww = w - inset * 2;
    const hh = h - inset * 2;
    r.rect(x0 + 2, y0, ww - 4, 1, color);
    r.rect(x0 + 2, y0 + hh - 1, ww - 4, 1, color);
    r.rect(x0, y0 + 2, 1, hh - 4, color);
    r.rect(x0 + ww - 1, y0 + 2, 1, hh - 4, color);
    r.rect(x0 + 1, y0 + 1, 1, 1, color);
    r.rect(x0 + ww - 2, y0 + 1, 1, 1, color);
    r.rect(x0 + 1, y0 + hh - 2, 1, 1, color);
    r.rect(x0 + ww - 2, y0 + hh - 2, 1, 1, color);
  };
  edge(0, accent.dark);
  edge(1, accent.light);
}

/** The pink bar behind the focused item. */
export function drawSelectBar(
  r: Renderer,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
): void {
  // A slow breath between two pinks, stepped so it stays on the palette.
  const lit = Math.floor(t * 2.5) % 2 === 0;
  r.rect(x + 1, y, w - 2, h, PINK.dark);
  r.rect(x, y + 1, w, h - 2, PINK.dark);
  r.rect(x + 1, y + 1, w - 2, h - 2, lit ? PINK.base : UI.select);
  r.rect(x + 2, y + 1, w - 4, 1, PINK.light);
  r.rect(x + 2, y + h - 2, w - 4, 1, PINK.dark);
  // End caps: a hot notch on each side.
  r.rect(x + 1, y + 3, 1, h - 6, PINK.hot);
  r.rect(x + w - 2, y + 3, 1, h - 6, PINK.hot);
}

export interface ButtonOpts {
  focused: boolean;
  pressed?: boolean;
  /** Seconds, for the selection bar's pulse. */
  t: number;
  color?: string;
  disabled?: boolean;
  /** Drawn right-aligned inside the button (settings rows). */
  value?: string;
  valueColor?: string;
  /** No plate behind an unfocused item (lists drawn straight on a backdrop). */
  bare?: boolean;
}

/** Vertical position of ui-font text centred in a box `h` tall. */
export function textY(y: number, h: number): number {
  return y + Math.floor((h - 8) / 2);
}

/** A menu item: label (and optional value), the pink bar when focused, 1 px press nudge. */
export function drawButton(r: Renderer, it: MenuItem, label: string, o: ButtonOpts): void {
  const p = o.pressed ? 1 : 0;
  const y = it.y + p;
  if (o.focused) {
    drawSelectBar(r, it.x, y, it.w, it.h, o.t);
  } else if (!o.bare) {
    r.ctx.globalAlpha = 0.55;
    r.rect(it.x + 1, y, it.w - 2, it.h, VOID.void);
    r.ctx.globalAlpha = 1;
    r.rect(it.x + 2, y + it.h - 1, it.w - 4, 1, VOID.grid);
  }
  const color = o.disabled ? DIM : (o.color ?? (o.focused ? WHITE : ITEM));
  const ty = textY(y, it.h);
  if (o.value === undefined) {
    r.text(label, it.x + it.w / 2, ty, { align: 'center', color });
    return;
  }
  r.text(label, it.x + 8, ty, { color });
  r.text(o.value, it.x + it.w - 8, ty, { align: 'right', color: o.valueColor ?? color });
}

/** Where a slider row's pips sit: the right part of the item. */
export function pipRect(it: MenuItem, total: number): { x: number; w: number; pw: number } {
  const pw = 9;
  const w = total * pw + (total - 1) * 2;
  return { x: it.x + it.w - 8 - w, w, pw };
}

/** A settings row whose value is `lit` of `total` pips. */
export function drawPipRow(
  r: Renderer,
  it: MenuItem,
  label: string,
  lit: number,
  total: number,
  o: ButtonOpts,
): void {
  drawButton(r, it, label, { ...o, value: '' });
  const p = o.pressed ? 1 : 0;
  const s = pipRect(it, total);
  const y = it.y + p + Math.floor(it.h / 2) - 4;
  for (let i = 0; i < total; i++) {
    const x = s.x + i * (s.pw + 2);
    const on = i < lit;
    r.rect(x, y, s.pw, 8, o.focused ? PINK.outline : VOID.indigo);
    if (!on) continue;
    r.rect(x + 1, y + 1, s.pw - 2, 6, o.focused ? WHITE : CYAN.base);
    r.rect(x + 1, y + 1, s.pw - 2, 1, o.focused ? WHITE : CYAN.hot);
    r.rect(x + 1, y + 6, s.pw - 2, 1, o.focused ? PINK.hot : CYAN.dark);
  }
}

/** Draws a sprite frame scaled by an integer, centred on its anchor. */
export function drawSpriteScaled(
  r: Renderer,
  id: string,
  x: number,
  y: number,
  scale: number,
  frame = 0,
): void {
  const c = getCompiled(id);
  if (!c) return;
  const f = ((Math.floor(frame) % c.frames) + c.frames) % c.frames;
  const dx = Math.round(x + r.shakeX) - c.ox * scale;
  const dy = Math.round(y + r.offsetY + r.shakeY) - c.oy * scale;
  r.ctx.drawImage(c.sheet, f * c.w, 0, c.w, c.h, dx, dy, c.w * scale, c.h * scale);
}

/** A row of `total` star sockets centred on `cx`, the first `lit` filled. */
export function drawStars(
  r: Renderer,
  cx: number,
  cy: number,
  lit: number,
  total = 3,
  scale = 1,
): void {
  const pitch = 11 * scale;
  const x0 = cx - ((total - 1) * pitch) / 2;
  for (let i = 0; i < total; i++) {
    const id = i < lit ? 'icon_star' : 'icon_star_empty';
    if (scale === 1) r.sprite(id, x0 + i * pitch, cy);
    else drawSpriteScaled(r, id, x0 + i * pitch, cy, scale);
  }
}

const bigCache = new Map<string, HTMLCanvasElement>();

/** Sunset bands for headings. */
export const BANDS_GOLD: readonly string[] = [YELLOW.hot, YELLOW.light, YELLOW.base, PINK.base];
export const BANDS_CYAN: readonly string[] = [WHITE, CYAN.hot, CYAN.light, CYAN.base];
export const BANDS_PINK: readonly string[] = [WHITE, PINK.hot, PINK.light, PINK.base];

export function rampBands(a: NeonRamp): readonly string[] {
  return [WHITE, a.hot, a.light, a.base];
}

function bigCanvas(
  str: string,
  scale: number,
  bands: readonly string[],
  outline: string,
): HTMLCanvasElement {
  const key = `${str}|${scale}|${outline}|${bands.join()}`;
  let c = bigCache.get(key);
  if (c) return c;
  const f = getFont('ui');
  const w = Math.max(1, measure(str) * scale);
  const h = f.cellH * scale;
  const face = document.createElement('canvas');
  face.width = w;
  face.height = h;
  const fctx = face.getContext('2d');
  c = document.createElement('canvas');
  c.width = w + 2;
  c.height = h + 2;
  const ctx = c.getContext('2d');
  if (!fctx || !ctx) return c;
  fctx.imageSmoothingEnabled = false;
  ctx.imageSmoothingEnabled = false;
  for (let oy = 0; oy <= 2; oy++) {
    for (let ox = 0; ox <= 2; ox++) {
      if (ox === 1 && oy === 1) continue;
      drawText(ctx, str, ox, oy, { scale, shadow: false, color: outline });
    }
  }
  drawText(fctx, str, 0, 0, { scale, shadow: false, color: '#ffffff' });
  // source-atop, not source-in: the latter erases everything outside each band's rect.
  fctx.globalCompositeOperation = 'source-atop';
  // Caps sit in rows 1..6 of the 8 px cell; band across those.
  const top = scale;
  const capH = 6 * scale;
  for (let i = 0; i < bands.length; i++) {
    const y0 = i === 0 ? 0 : top + Math.floor((i * capH) / bands.length);
    const y1 = i === bands.length - 1 ? h : top + Math.floor(((i + 1) * capH) / bands.length);
    fctx.fillStyle = bands[i] as string;
    fctx.fillRect(0, y0, w, y1 - y0);
  }
  ctx.drawImage(face, 1, 1);
  if (bigCache.size > 64) bigCache.clear();
  bigCache.set(key, c);
  return c;
}

/** Scaled-up heading with a banded vertical gradient and a 1 px outline, centred on `cx`. */
export function drawBigText(
  r: Renderer,
  str: string,
  cx: number,
  y: number,
  scale: number,
  bands: readonly string[],
  outline: string = VOID.void,
): void {
  const c = bigCanvas(str, scale, bands, outline);
  r.ctx.drawImage(c, Math.round(cx - c.width / 2), Math.round(y + r.offsetY) - 1);
}

export function bigTextWidth(str: string, scale: number): number {
  return measure(str) * scale + 2;
}
