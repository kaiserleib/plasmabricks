import { describe, expect, it } from 'vitest';
import { BRICKS } from '../content/bricks';
import { BRICK_RAMPS, isSnesColor, mix, NEON, OUTLINE, RAMPS, snes, UI } from './palette';

describe('snes()', () => {
  it('rounds each channel to the nearest multiple of 8', () => {
    expect(snes('#2243a3')).toBe('#2040a0');
    expect(snes('#050b0c')).toBe('#080810');
    expect(snes(34, 67, 163)).toBe('#2040a0');
  });

  it('clamps to the 0..248 range', () => {
    expect(snes('#ffffff')).toBe('#f8f8f8');
    expect(snes(-10, 300, 252)).toBe('#00f8f8');
  });

  it('is idempotent and accepts hex without #', () => {
    expect(snes(snes('#123456'))).toBe(snes('#123456'));
    expect(snes('abcdef')).toBe(snes('#abcdef'));
  });

  it('rejects malformed colors', () => {
    expect(() => snes('#fff')).toThrow(/bad color/);
  });
});

describe('palette', () => {
  it('every exported ramp color is 15-bit quantized', () => {
    let n = 0;
    for (const [name, ramp] of Object.entries(RAMPS)) {
      for (const [key, color] of Object.entries(ramp)) {
        expect(isSnesColor(color), `${name}.${key} = ${color}`).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(50);
  });

  it('has the art-direction neons, quantized', () => {
    expect(NEON.pink).toBe(snes('#ff2a9d'));
    expect(NEON.cyan).toBe(snes('#2de2e6'));
    expect(RAMPS.VOID!.void).toBe(snes('#0d0221'));
    expect(RAMPS.CHROME!.hot).toBe(snes('#f0f4ff'));
  });

  it('material ramps get brighter from outline to hot', () => {
    const luma = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    };
    for (const [name, r] of Object.entries(RAMPS)) {
      if (!('outline' in r && 'hot' in r)) continue;
      const steps = [r.outline, r.dark, r.base, r.light, r.hot].map((c) => luma(c as string));
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i], `${name} step ${i}`).toBeGreaterThan(steps[i - 1] as number);
      }
    }
  });

  it('every brick has a ramp', () => {
    for (const b of BRICKS) if (b) expect(BRICK_RAMPS[b.id], b.id).toBeDefined();
  });

  it('keeps the UI keys the font, windows and bars read', () => {
    for (const k of [
      'windowTop',
      'windowBottom',
      'border',
      'borderOuter',
      'borderShade',
      'text',
      'textDim',
      'textGold',
      'textDebug',
      'cursor',
      'barBack',
      'barFill',
      'barHigh',
      'barWarn',
      'shadow',
    ]) {
      expect(UI, k).toHaveProperty(k);
    }
  });

  it('outline is dark but not pure black', () => {
    expect(OUTLINE).not.toBe('#000000');
    expect(isSnesColor(OUTLINE)).toBe(true);
  });

  it('mix() stays quantized', () => {
    for (let t = 0; t <= 1; t += 0.1) expect(isSnesColor(mix('#102030', '#f0e0d0', t))).toBe(true);
  });

  it('isSnesColor rejects off-grid channels', () => {
    expect(isSnesColor('#f8f8f8')).toBe(true);
    expect(isSnesColor('#f8f8f9')).toBe(false);
    expect(isSnesColor('#F8F8F8')).toBe(false);
  });
});
