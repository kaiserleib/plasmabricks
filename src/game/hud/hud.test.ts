import { describe, expect, it } from 'vitest';
import { computeLayout, PLAYFIELD_H } from '../../engine/display';
import { BRICK_TOP, PADDLE_H, PADDLE_Y } from '../../sim/types';
import { createWorld } from '../../sim/world';
import { hudLayout, hudModule, hudPauseHit, setHudViewport } from './index';
import {
  BAND_MIN,
  BOTTOM_ROW_H,
  computeHudLayout,
  defaultViewport,
  inRect,
  TOP_ROW_H,
  viewportFromLayout,
} from './layout';
import { HudState } from './state';
import { comboText, formatScore, NumberText } from './widgets';

const at = (h: number) => computeHudLayout(defaultViewport(240, h, Math.floor((h - 400) / 2)));

describe('computeHudLayout', () => {
  it('overlays the playfield at 400: above the bricks, below the paddle', () => {
    const l = at(400);
    expect(l.topBand).toBe(false);
    expect(l.bottomBand).toBe(false);
    expect(l.topRowY).toBeGreaterThanOrEqual(0);
    expect(l.topRowY + TOP_ROW_H).toBeLessThanOrEqual(BRICK_TOP - 4);
    expect(l.bottomRowY).toBeGreaterThan(PADDLE_Y + PADDLE_H / 2);
    expect(l.bottomRowY + BOTTOM_ROW_H).toBeLessThanOrEqual(400);
    // The boss bar (12 px) fits between the top row and the first brick row.
    expect(l.bossY).toBeGreaterThanOrEqual(l.topRowY + TOP_ROW_H);
    expect(l.bossY + 12).toBeLessThanOrEqual(BRICK_TOP);
  });

  it('uses 30 px bands at 460', () => {
    const l = at(460);
    expect(l.topBand && l.bottomBand).toBe(true);
    expect(l.pfTop).toBe(30);
    expect(l.topBandRect).toEqual({ x: 0, y: 0, w: 240, h: 30 });
    expect(l.bottomBandRect).toEqual({ x: 0, y: 430, w: 240, h: 30 });
    expect(l.topRowY).toBeGreaterThanOrEqual(0);
    expect(l.topRowY + TOP_ROW_H).toBeLessThanOrEqual(l.pfTop - 2);
    expect(l.bottomRowY).toBeGreaterThanOrEqual(l.pfBottom + 2);
    expect(l.bottomRowY + BOTTOM_ROW_H).toBeLessThanOrEqual(460);
    expect(l.bossY).toBeGreaterThanOrEqual(l.pfTop);
    expect(l.bossY + 12).toBeLessThanOrEqual(l.pfTop + BRICK_TOP);
  });

  it('hugs the playfield in the tall bands at 520', () => {
    const l = at(520);
    expect(l.topBand && l.bottomBand).toBe(true);
    expect(l.pfBottom).toBe(60 + PLAYFIELD_H);
    expect(l.topRowY).toBe(60 - 5 - TOP_ROW_H);
    expect(l.bottomRowY).toBe(464);
  });

  it('overlays when the band is too thin or the safe area eats it', () => {
    expect(at(400 + 2 * BAND_MIN - 2).topBand).toBe(false);
    expect(at(400 + 2 * BAND_MIN).topBand).toBe(true);
    const v = defaultViewport(240, 440, 20);
    v.safe.top = 6;
    const l = computeHudLayout(v);
    expect(l.topBand).toBe(false);
    expect(l.bottomBand).toBe(true);
    expect(l.topRowY).toBe(23);
  });

  it('keeps rows inside left/right safe insets', () => {
    const v = defaultViewport(240, 400, 0);
    v.safe.left = 10;
    v.safe.right = 12;
    const l = computeHudLayout(v);
    expect(l.left).toBeGreaterThanOrEqual(10);
    expect(l.pauseIcon.x + l.pauseIcon.w).toBeLessThanOrEqual(240 - 12);
  });
});

describe('pause hit test', () => {
  it('gives the button a ≥44 CSS px hit area inside the buffer', () => {
    for (const h of [400, 460, 520]) {
      const v = defaultViewport(240, h, Math.floor((h - 400) / 2));
      v.logicalPerCss = 240 / 390;
      const l = computeHudLayout(v);
      expect(l.pauseHit.w / v.logicalPerCss).toBeGreaterThanOrEqual(44);
      expect(l.pauseHit.h / v.logicalPerCss).toBeGreaterThanOrEqual(44);
      expect(l.pauseHit.x + l.pauseHit.w).toBeLessThanOrEqual(240);
      expect(l.pauseHit.y).toBeGreaterThanOrEqual(0);
      expect(inRect(l.pauseHit, l.pauseIcon.x + 4, l.pauseIcon.y + 4)).toBe(true);
      expect(inRect(l.pauseHit, 120, l.pfTop + 200)).toBe(false);
    }
  });

  it('hudPauseHit follows the display layout', () => {
    // A 390×844 phone at dpr 3.
    const d = computeLayout(390, 844, 3);
    setHudViewport(d);
    const l = hudLayout();
    expect(l.fromDisplay).toBe(true);
    expect(l.height).toBe(d.logicalH);
    const perCss = viewportFromLayout(d).logicalPerCss;
    expect(l.pauseHit.w / perCss).toBeGreaterThanOrEqual(44);
    expect(hudPauseHit(l.pauseIcon.x + 4, l.pauseIcon.y + 4)).toBe(true);
    expect(hudPauseHit(239, l.pauseIcon.y)).toBe(true);
    expect(hudPauseHit(120, l.pauseIcon.y + 4)).toBe(false);
    expect(hudPauseHit(l.pauseIcon.x + 4, l.pfTop + 200)).toBe(false);
    expect(hudPauseHit(10, l.bottomRowY)).toBe(false);
  });
});

describe('score text', () => {
  it('pads to 6 digits and clamps', () => {
    expect(formatScore(0)).toBe('000000');
    expect(formatScore(1234.9)).toBe('001234');
    expect(formatScore(-5)).toBe('000000');
    expect(formatScore(1234567)).toBe('1234567');
  });

  it('rebuilds the string only when the number changes', () => {
    const t = new NumberText(formatScore);
    const a = t.get(120);
    expect(t.get(120)).toBe(a);
    expect(t.get(120)).toBe('000120');
    expect(t.builds).toBe(1);
    expect(t.get(130)).toBe('000130');
    expect(t.builds).toBe(2);
  });

  it('has a string for every combo', () => {
    expect(comboText(1)).toBe('×1');
    expect(comboText(7)).toBe('×7');
    expect(comboText(99)).toBe('×16');
    expect(comboText(0)).toBe('×1');
  });
});

describe('HudState', () => {
  it('tracks each effect against its starting length', () => {
    const st = new HudState();
    const w = createWorld();
    w.run.effects.wide = 20;
    st.update(w, 1 / 60);
    w.run.effects.wide = 5;
    st.update(w, 1 / 60);
    expect(st.effectMax.wide).toBe(20);
    // Picked up again while running: the bar refills against the new length.
    w.run.effects.wide = 12;
    st.update(w, 1 / 60);
    expect(st.effectMax.wide).toBe(12);
    w.run.effects.wide = 0;
    st.update(w, 1 / 60);
    expect(st.effectMax.wide).toBe(0);
  });

  it('estimates boss max hp from the first hit', () => {
    const st = new HudState();
    st.onBossSpawned('sunspot', undefined);
    expect(st.bossActive).toBe(true);
    expect(st.bossName).toBe('SUNSPOT');
    expect(st.bossFraction).toBe(1);
    st.onBossHit(19);
    expect(st.bossMaxHp).toBe(20);
    expect(st.bossFraction).toBeCloseTo(0.95);
    st.onBossHit(10);
    expect(st.bossFraction).toBeCloseTo(0.5);
    st.clearBoss();
    expect(st.bossActive).toBe(false);
  });

  it('uses maxHp when the spawn event carries one', () => {
    const st = new HudState();
    st.onBossSpawned('strobe', 30);
    st.onBossHit(15);
    expect(st.bossMaxHp).toBe(30);
    expect(st.bossFraction).toBeCloseTo(0.5);
  });
});

describe('hudModule', () => {
  it('is one z-100 layer and never writes the world', () => {
    expect(hudModule.layers?.map((l) => l.z)).toEqual([100]);
    const w = createWorld();
    hudModule.init?.(w);
    w.events.emit('bossSpawned', { id: 'sunspot' });
    w.events.emit('bossHit', { id: 'sunspot', hpLeft: 4, x: 0, y: 0 });
    w.events.emit('comboChanged', { combo: 3 });
    w.events.emit('energyEmpty', {});
    const before = JSON.stringify({ run: w.run, paddle: w.paddle, phase: w.phase });
    for (const s of hudModule.systems ?? []) s.update(w, 1 / 60);
    expect(JSON.stringify({ run: w.run, paddle: w.paddle, phase: w.phase })).toBe(before);
  });
});
