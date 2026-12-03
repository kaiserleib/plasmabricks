import { TUNING } from '../../content/tuning';
import { drawText } from '../../gfx/font';
import {
  CYAN,
  MINT,
  mix,
  NEON,
  ORANGE,
  PINK,
  UI,
  VIOLET,
  VOID,
  WHITE,
  YELLOW,
} from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import type { Effects } from '../../sim/types';
import type { HudLayout, Rect } from './layout';
import { TIMED_EFFECTS, type HudState, type TimedEffect } from './state';

const SCORE_DIGITS = 6;
export const ENERGY_W = 120;
const ENERGY_H = 8;
const SEG = 2;
const SEGS = (ENERGY_W - 2) / SEG;
const LIFE_STEP = 8;
const PIP_W = 9;
const PIP_STEP = 12;
export const BOSS_BAR_W = 160;

/** Formats numbers into strings only when they change, so steady frames don't allocate. */
export class NumberText {
  private value = NaN;
  text = '';
  /** How many times the string was rebuilt (for tests). */
  builds = 0;
  constructor(private readonly format: (n: number) => string) {}

  get(n: number): string {
    if (n !== this.value) {
      this.value = n;
      this.text = this.format(n);
      this.builds++;
    }
    return this.text;
  }
}

export const formatScore = (n: number): string =>
  String(Math.max(0, Math.floor(n))).padStart(SCORE_DIGITS, '0');

const COMBO_TEXT: readonly string[] = Array.from(
  { length: TUNING.maxCombo + 1 },
  (_, i) => `×${i}`,
);
export function comboText(combo: number): string {
  const c = Math.min(TUNING.maxCombo, Math.max(1, Math.floor(combo)));
  return COMBO_TEXT[c] as string;
}

// The meter runs cyan at the paddle end to hot pink at full, like the jet's dye.
const FILL: readonly string[] = Array.from({ length: SEGS }, (_, i) =>
  mix(CYAN.base, PINK.base, i / (SEGS - 1)),
);
const FILL_HI: readonly string[] = Array.from({ length: SEGS }, (_, i) =>
  mix(CYAN.hot, PINK.hot, i / (SEGS - 1)),
);
const FILL_DARK: readonly string[] = Array.from({ length: SEGS }, (_, i) =>
  mix(CYAN.dark, PINK.dark, i / (SEGS - 1)),
);
const RAINBOW_KEYS = [NEON.pink, NEON.orange, NEON.yellow, NEON.mint, NEON.cyan, NEON.violet];
const RAINBOW_STEPS = 4;
const RAINBOW: readonly string[] = RAINBOW_KEYS.flatMap((c, i) =>
  Array.from({ length: RAINBOW_STEPS }, (_, j) =>
    mix(c, RAINBOW_KEYS[(i + 1) % RAINBOW_KEYS.length] as string, j / RAINBOW_STEPS),
  ),
);

const BAND_COLOR = mix(VOID.indigo, VOID.void, 0.6);
const SCORE_TEXT = { color: UI.text } as const;
const LEVEL_TEXT = { color: UI.textCyan, align: 'center', font: 'small' } as const;
const SERVE_TEXT = { color: UI.textCyan, align: 'center', font: 'small' } as const;
const HINT_TEXT = { color: UI.textPink, align: 'center', font: 'small' } as const;
const BOSS_TEXT = { color: UI.textPink, align: 'center', font: 'small' } as const;
const FLASH = { flash: true } as const;

/** Solid band with a neon double edge on the playfield side. */
export function drawBand(r: Renderer, rect: Rect, innerY: number, outerY: number): void {
  if (rect.h <= 0) return;
  r.rect(rect.x, rect.y, rect.w, rect.h, BAND_COLOR);
  r.rect(rect.x, innerY, rect.w, 1, PINK.base);
  r.rect(rect.x, outerY, rect.w, 1, VIOLET.dark);
}

export function drawTopRow(
  r: Renderer,
  l: HudLayout,
  st: HudState,
  score: string,
  level: string,
  lives: number,
): void {
  const y = l.topRowY;
  r.text(score, l.left, y + 1, SCORE_TEXT);
  if (level) r.text(level, l.width / 2, y + 2, LEVEL_TEXT);
  const n = Math.min(TUNING.maxLives, Math.max(0, Math.floor(lives)));
  const lx = l.pauseIcon.x - 8;
  for (let i = 0; i < n; i++) r.sprite('icon_life', lx - i * LIFE_STEP, y + 4);
  // The life just lost blinks out instead of vanishing.
  if (st.lifeLostT > 0 && n < TUNING.maxLives && Math.floor(st.lifeLostT * 12) % 2 === 0) {
    r.sprite('icon_life', lx - n * LIFE_STEP, y + 4, FLASH);
  }
  r.sprite('icon_pause', l.pauseIcon.x + 4, l.pauseIcon.y + 4);
}

/** The plasma reserve: a wide bar filling cyan → pink; blinks when dry, rainbow on overcharge. */
export function drawEnergy(
  r: Renderer,
  st: HudState,
  x: number,
  y: number,
  energy: number,
  overcharge: boolean,
): void {
  const e = overcharge ? 1 : Math.min(1, Math.max(0, energy));
  const empty = !overcharge && (e <= 0.01 || st.emptyT > 0);
  const blink = Math.floor(st.t * 10) % 2 === 0;
  const pulse = Math.floor(st.t * 5) % 2 === 0;

  r.sprite('icon_energy', x + 3, y + 6, empty && blink ? FLASH : undefined);
  const bx = x + 10;
  const by = y + 2;
  let frame: string = CYAN.dark;
  if (overcharge) frame = pulse ? WHITE : YELLOW.base;
  else if (empty) frame = blink ? WHITE : PINK.base;
  else if (e < 0.25) frame = pulse ? PINK.base : PINK.dark;
  r.rect(bx, by, ENERGY_W, ENERGY_H, frame);
  r.rect(bx + 1, by + 1, ENERGY_W - 2, ENERGY_H - 2, empty && blink ? PINK.outline : UI.barBack);

  const fw = Math.round((ENERGY_W - 2) * e);
  const scroll = Math.floor(st.t * 24);
  for (let i = 0; i * SEG < fw; i++) {
    const w = Math.min(SEG, fw - i * SEG);
    const sx = bx + 1 + i * SEG;
    if (overcharge) {
      const c = RAINBOW[(((i - scroll) % RAINBOW.length) + RAINBOW.length) % RAINBOW.length];
      r.rect(sx, by + 1, w, ENERGY_H - 2, c as string);
      r.rect(sx, by + 1, w, pulse ? 2 : 1, WHITE);
    } else {
      r.rect(sx, by + 1, w, ENERGY_H - 2, FILL[i] as string);
      r.rect(sx, by + 1, w, 1, FILL_HI[i] as string);
      r.rect(sx, by + ENERGY_H - 2, w, 1, FILL_DARK[i] as string);
    }
  }
  // A bright cap on the leading edge so small changes read.
  if (!overcharge && fw > 0 && fw < ENERGY_W - 2) r.rect(bx + fw, by + 1, 1, ENERGY_H - 2, WHITE);
}

const COMBO_COLORS: readonly string[] = [
  UI.textDim,
  UI.textCyan,
  MINT.base,
  YELLOW.base,
  ORANGE.base,
  PINK.base,
  PINK.light,
];
const comboOpts: { color: string; align: 'center'; scale: number } = {
  color: WHITE,
  align: 'center',
  scale: 1,
};

/** "×7": dim at ×1, brighter through the neons as it climbs, double size from ×4. */
export function drawCombo(r: Renderer, st: HudState, cx: number, y: number, combo: number): void {
  const c = Math.min(TUNING.maxCombo, Math.max(1, Math.floor(combo)));
  const big = c >= 4;
  const pop = st.comboPopT > 0;
  const maxed = c >= TUNING.maxCombo && Math.floor(st.t * 8) % 2 === 0;
  const tier = c <= 1 ? 0 : Math.min(COMBO_COLORS.length - 1, 1 + Math.floor((c - 2) / 3));
  comboOpts.color = pop || maxed ? WHITE : (COMBO_COLORS[tier] as string);
  comboOpts.scale = big ? 2 : 1;
  // HUD draws with offsetY and shake zeroed, so ctx coords are buffer coords.
  drawText(r.ctx, comboText(c), cx, y + (big ? 0 : 3) - (pop ? 1 : 0), comboOpts);
}

const EFFECT_LETTER: Record<TimedEffect | 'barrier', string> = {
  wide: 'W',
  overcharge: 'O',
  slow: 'S',
  fire: 'F',
  catch: 'C',
  barrier: 'B',
};
const EFFECT_COLOR: Record<TimedEffect | 'barrier', string> = {
  wide: CYAN.base,
  overcharge: YELLOW.base,
  slow: MINT.base,
  fire: ORANGE.base,
  catch: VIOLET.light,
  barrier: PINK.light,
};
const pipText: { color: string; align: 'center'; font: 'small' } = {
  color: WHITE,
  align: 'center',
  font: 'small',
};

/** Active effects as letter-over-bar pips, packed leftward from `right`. */
export function drawEffects(
  r: Renderer,
  st: HudState,
  right: number,
  y: number,
  fx: Effects,
): void {
  let x = right - PIP_W;
  if (fx.barrier > 0) {
    drawPipLetter(r, 'barrier', x, y, true);
    // A count, not a timer: one block per save in hand.
    const n = Math.min(3, Math.floor(fx.barrier));
    r.rect(x, y + 7, PIP_W, 3, UI.barBack);
    for (let i = 0; i < n; i++) r.rect(x + 1 + i * 3, y + 8, 2, 1, EFFECT_COLOR.barrier);
    x -= PIP_STEP;
  }
  for (let i = TIMED_EFFECTS.length - 1; i >= 0; i--) {
    const k = TIMED_EFFECTS[i] as TimedEffect;
    const t = fx[k];
    if (t <= 0) continue;
    // Blink the last two seconds so expiry isn't a surprise.
    drawPipLetter(r, k, x, y, t > 2 || Math.floor(t * 6) % 2 === 0);
    const max = st.effectMax[k] > 0 ? st.effectMax[k] : t;
    r.rect(x, y + 7, PIP_W, 3, UI.barBack);
    const w = Math.max(1, Math.round((PIP_W - 2) * Math.min(1, t / max)));
    r.rect(x + 1, y + 8, w, 1, EFFECT_COLOR[k]);
    x -= PIP_STEP;
  }
}

function drawPipLetter(
  r: Renderer,
  k: TimedEffect | 'barrier',
  x: number,
  y: number,
  lit: boolean,
): void {
  pipText.color = lit ? EFFECT_COLOR[k] : UI.textDim;
  r.text(EFFECT_LETTER[k], x + 5, y + 1, pipText);
}

export function drawBottomRow(
  r: Renderer,
  l: HudLayout,
  st: HudState,
  energy: number,
  combo: number,
  fx: Effects,
): void {
  const y = l.bottomRowY;
  drawEnergy(r, st, l.left, y, energy, fx.overcharge > 0);
  drawCombo(r, st, l.left + 10 + ENERGY_W + 16, y, combo);
  drawEffects(r, st, l.right, y, fx);
}

export function drawBossBar(r: Renderer, l: HudLayout, st: HudState): void {
  const y = l.bossY;
  const x = (l.width - BOSS_BAR_W) / 2;
  r.text(st.bossName, l.width / 2, y, BOSS_TEXT);
  const flash = st.bossFlashT > 0;
  r.rect(x, y + 7, BOSS_BAR_W, 5, flash ? WHITE : PINK.dark);
  r.rect(x + 1, y + 8, BOSS_BAR_W - 2, 3, UI.barBack);
  const w = Math.round((BOSS_BAR_W - 2) * st.bossFraction);
  if (w <= 0) return;
  r.rect(x + 1, y + 8, w, 3, flash ? PINK.hot : PINK.base);
  r.rect(x + 1, y + 8, w, 1, flash ? WHITE : PINK.light);
}

/** Blinking prompt above the paddle; `x`, `y` in buffer px. */
export function drawServeHint(r: Renderer, st: HudState, x: number, y: number): void {
  if (Math.floor(st.t * 2.5) % 2 === 0) r.text('TAP TO SERVE', x, y, SERVE_TEXT);
}

export function drawJetHint(r: Renderer, x: number, y: number): void {
  r.text('↑ JET  ↓ PULL', x, y, HINT_TEXT);
}
