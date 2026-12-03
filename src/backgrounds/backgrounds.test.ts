import { describe, expect, it } from 'vitest';
import { MAX_LEVEL, css, lum } from './bitmap';
import { THEME_IDS, buildTheme, resolveThemeId, type AnimCtx } from './themes';

/** Records every color the animated parts use. */
function recorder(): { ctx: AnimCtx; colors: Set<string>; rects: number } {
  const colors = new Set<string>();
  const state = { colors, rects: 0, ctx: null as unknown as AnimCtx };
  let style = '';
  state.ctx = {
    get fillStyle() {
      return style;
    },
    set fillStyle(v: string | CanvasGradient | CanvasPattern) {
      style = String(v);
      colors.add(style);
    },
    globalAlpha: 1,
    fillRect() {
      state.rects++;
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    fill() {
      state.rects++;
    },
  };
  return state;
}

describe('background themes', () => {
  it('resolves unknown ids to zone1', () => {
    expect(resolveThemeId('zone3')).toBe('zone3');
    expect(resolveThemeId('nope')).toBe('zone1');
    expect(resolveThemeId(null)).toBe('zone1');
    expect(resolveThemeId('toString')).toBe('zone1');
  });

  it('caps a color at 35% brightness', () => {
    expect(css(lum('#ffffff', 1))).toBe('#585858');
    expect(css([255, 0, 0])).toBe('#580000');
  });

  for (const h of [400, 520]) {
    for (const id of THEME_IDS) {
      it(`${id} at 240x${h}: dim, quantized, opaque, animated`, () => {
        const theme = buildTheme(id, 240, h);
        const px = theme.pixels;
        expect(px.length).toBe(240 * h * 4);
        let max = 0;
        let lit = 0;
        for (let i = 0; i < px.length; i += 4) {
          const m = Math.max(px[i]!, px[i + 1]!, px[i + 2]!);
          if (m > max) max = m;
          if (m >= 48) lit++;
          if ((px[i]! | px[i + 1]! | px[i + 2]!) & 7) throw new Error('not 5-bit color');
          if (px[i + 3] !== 255) throw new Error('not opaque');
        }
        expect(max).toBeLessThanOrEqual(MAX_LEVEL);
        // Not a black screen either.
        expect(lit).toBeGreaterThan(500);

        const rec = recorder();
        for (let t = 0; t < 20; t += 0.37) theme.animate(rec.ctx, t);
        expect(rec.rects).toBeGreaterThan(0);
        expect(rec.ctx.globalAlpha).toBe(1);
        for (const c of rec.colors) {
          const n = parseInt(c.slice(1), 16);
          expect(Math.max((n >> 16) & 255, (n >> 8) & 255, n & 255)).toBeLessThanOrEqual(MAX_LEVEL);
        }
      });
    }
  }

  it('makes the five themes visibly different', () => {
    const built = THEME_IDS.map((id) => buildTheme(id, 240, 480).pixels);
    for (let a = 0; a < built.length; a++) {
      for (let b = a + 1; b < built.length; b++) {
        let diff = 0;
        const pa = built[a]!;
        const pb = built[b]!;
        for (let i = 0; i < pa.length; i += 4) {
          if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2]) diff++;
        }
        expect(diff / (240 * 480)).toBeGreaterThan(0.3);
      }
    }
  });
});
