import { describe, expect, it, vi } from 'vitest';
import { LEVELS, type LevelDef } from '../content/levels';
import type { ScenePointer } from '../engine/scene';
import { createDefaultSave, normalize } from '../meta';
import {
  afterClear,
  debugSave,
  demoLevelCount,
  isLevelUnlocked,
  pageOfLevel,
  playTarget,
  totalStars,
  unlockedCount,
  zoneInfo,
  zonePages,
} from './campaign';
import { wasdNav } from './keys';
import {
  chrome,
  distanceOut,
  embolden,
  LOGO_CHROME,
  LOGO_NEON,
  logoMask,
  neonTube,
  scaleMask,
  textMask,
  trimPad,
} from './logo';
import { hitTest, Menu, navTarget, type MenuItem } from './menu';
import { countUp, formatScore, starsShown, summarizeResult } from './results';
import {
  cycleQuality,
  pipCount,
  pipTotal,
  resolveQuality,
  SLIDERS,
  snapSetting,
  stepSetting,
} from './settings';

const item = (id: string, x: number, y: number, w = 100, h = 20): MenuItem => ({ id, x, y, w, h });
const list = [item('a', 20, 10), item('b', 20, 40), item('c', 20, 70)];
const grid = [
  item('tl', 0, 0, 50, 50),
  item('tr', 60, 0, 50, 50),
  item('bl', 0, 60, 50, 50),
  item('br', 60, 60, 50, 50),
];

function ptr(
  type: ScenePointer['type'],
  x: number,
  y: number,
  id = 1,
  pointerType = 'touch',
): ScenePointer {
  return { type, x, y, id, pointerType };
}

describe('hitTest', () => {
  it('finds the item under the point', () => {
    expect(hitTest(list, 50, 45, 1)).toBe(1);
    expect(hitTest(list, 50, 35, 1)).toBe(-1);
  });

  it('grows small items to the minimum tap size, nearest centre winning', () => {
    const small = [item('x', 0, 0, 10, 10), item('y', 0, 30, 10, 10)];
    expect(hitTest(small, 5, 13, 22)).toBe(0);
    expect(hitTest(small, 5, 27, 22)).toBe(1);
    expect(hitTest(small, 5, 13, 1)).toBe(-1);
  });

  it('prefers the item the point is really inside over a grown neighbour', () => {
    const rows = [item('x', 0, 0, 100, 20), item('y', 0, 20, 100, 20)];
    expect(hitTest(rows, 50, 19, 44)).toBe(0);
    expect(hitTest(rows, 50, 21, 44)).toBe(1);
  });
});

describe('navTarget', () => {
  it('moves through a list and wraps vertically', () => {
    expect(navTarget(list, 0, 0, 1)).toBe(1);
    expect(navTarget(list, 2, 0, 1)).toBe(0);
    expect(navTarget(list, 0, 0, -1)).toBe(2);
  });

  it('moves spatially in a grid without wrapping sideways', () => {
    expect(navTarget(grid, 0, 1, 0)).toBe(1);
    expect(navTarget(grid, 0, 0, 1)).toBe(2);
    expect(navTarget(grid, 3, -1, 0)).toBe(2);
    expect(navTarget(grid, 1, 1, 0)).toBe(-1);
  });
});

describe('Menu', () => {
  it('activates on release over the pressed item only', () => {
    const activate = vi.fn();
    const m = new Menu({ activate });
    m.setItems(list.map((i) => ({ ...i })));
    m.pointer(ptr('down', 50, 45));
    expect(m.focus).toBe(1);
    m.pointer(ptr('up', 50, 75));
    expect(activate).not.toHaveBeenCalled();
    m.pointer(ptr('down', 50, 45));
    m.pointer(ptr('up', 50, 46));
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('drops a press that is cancelled (a swipe took it over)', () => {
    const activate = vi.fn();
    const m = new Menu({ activate });
    m.setItems(list.map((i) => ({ ...i })));
    m.pointer(ptr('down', 50, 45));
    m.pointer(ptr('cancel', 50, 45));
    m.pointer(ptr('up', 50, 45));
    expect(activate).not.toHaveBeenCalled();
    expect(m.pressed).toBe(-1);
  });

  it('hover focuses with a mouse but not with touch', () => {
    const moved = vi.fn();
    const m = new Menu({ activate: () => {}, moved });
    m.setItems(list.map((i) => ({ ...i })));
    m.pointer(ptr('move', 50, 75, 1, 'touch'));
    expect(m.focus).toBe(0);
    m.pointer(ptr('move', 50, 75, 1, 'mouse'));
    expect(m.focus).toBe(2);
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it('keyboard: arrows move focus and confirm activates the focused item', () => {
    const activate = vi.fn();
    const m = new Menu({ activate });
    m.setItems(list.map((i) => ({ ...i })));
    m.nav(0, 1);
    m.nav(0, 1);
    m.confirm();
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ id: 'c' }));
  });

  it('routes left/right on sliders to adjust and drags to drag', () => {
    const adjust = vi.fn();
    const drag = vi.fn();
    const activate = vi.fn();
    const m = new Menu({ activate, adjust, drag });
    m.setItems([{ ...item('vol', 0, 0), slider: true }, item('done', 0, 30)]);
    m.nav(1, 0);
    expect(adjust).toHaveBeenCalledWith(expect.objectContaining({ id: 'vol' }), 1);
    m.pointer(ptr('down', 30, 10));
    m.pointer(ptr('move', 60, 12));
    m.pointer(ptr('up', 60, 12));
    expect(drag.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [30, true],
      [60, false],
    ]);
    expect(activate).not.toHaveBeenCalled();
  });

  it('keeps focus on the same id across setItems', () => {
    const m = new Menu({ activate: () => {} });
    m.setItems(list.map((i) => ({ ...i })));
    m.focusId('c');
    m.setItems([item('c', 0, 0), item('a', 0, 30)]);
    expect(m.focused?.id).toBe('c');
  });
});

describe('logo', () => {
  it('builds a mask from the ui font, emboldens and scales it', () => {
    const m = textMask('I');
    expect(m.bits.some((b) => b === 1)).toBe(true);
    const b = embolden(m);
    expect(b.w).toBe(m.w + 1);
    const s = scaleMask(b, 3, 5);
    expect([s.w, s.h]).toEqual([b.w * 3, b.h * 5]);
  });

  it('trims empty rows and pads evenly', () => {
    const m = trimPad(logoMask('A', 2, 2), 3);
    expect(m.bits.slice(0, m.w * 3).every((b) => b === 0)).toBe(true);
    expect(m.bits.slice(m.w * 3, m.w * 4).some((b) => b === 1)).toBe(true);
    expect(m.bits.slice(m.w * (m.h - 4), m.w * (m.h - 3)).some((b) => b === 1)).toBe(true);
  });

  it('measures rings outward from the lettering', () => {
    const m = { w: 5, h: 5, bits: new Uint8Array(25) };
    m.bits[12] = 1;
    const d = distanceOut(m, 2);
    expect(d[12]).toBe(0);
    expect(d[6]).toBe(1);
    expect(d[0]).toBe(2);
  });

  it('chrome: banded face, extrusion and outline rings, transparent corners', () => {
    const p = chrome(logoMask('AB', 3, 4), LOGO_CHROME);
    expect(p.px.length).toBe(p.w * p.h);
    for (const c of [...LOGO_CHROME.face, ...LOGO_CHROME.extrude, ...LOGO_CHROME.outline])
      expect(p.px).toContain(c);
    expect(p.px[0]).toBeNull();
  });

  it('neon: a lit edge around a dark face, with glow rings outside', () => {
    const p = neonTube(logoMask('B', 5, 4), LOGO_NEON);
    for (const c of [LOGO_NEON.core, LOGO_NEON.fill, ...LOGO_NEON.glow]) expect(p.px).toContain(c);
  });

  it('both lines fit the 240 px buffer', () => {
    expect(chrome(logoMask('PLASMA', 5, 6), LOGO_CHROME).w).toBeLessThanOrEqual(232);
    expect(neonTube(logoMask('BRICKS', 5, 4), LOGO_NEON).w).toBeLessThanOrEqual(232);
  });
});

const TWENTY = LEVELS;

describe('campaign flow', () => {
  it('the campaign: five levels per zone with ids 1-1..4-5', () => {
    expect(TWENTY).toHaveLength(20);
    expect(TWENTY.map((l) => l.id).slice(0, 6)).toEqual(['1-1', '1-2', '1-3', '1-4', '1-5', '2-1']);
    expect(TWENTY[19]).toMatchObject({ id: '4-5', zone: 4, bg: 'zone4' });
  });

  it('pages levels by zone', () => {
    const pages = zonePages(TWENTY);
    expect(pages.map((p) => p.zone)).toEqual([1, 2, 3, 4]);
    expect(pages[2]?.levels).toEqual([10, 11, 12, 13, 14]);
    expect(pageOfLevel(pages, 7)).toBe(1);
    expect(pageOfLevel(pages, 99)).toBe(0);
    expect(zonePages([TWENTY[0] as LevelDef])).toEqual([{ zone: 1, levels: [0] }]);
  });

  it('names every campaign zone and survives an unknown one', () => {
    expect(zoneInfo(1).name).toBe('SUNSET STRIP');
    expect(zoneInfo(4).name).toBe('MIDNIGHT MAINFRAME');
    expect(zoneInfo(9).name).toBe('ZONE 9');
  });

  it('PLAY starts the furthest unlocked level, capped at the last', () => {
    expect(playTarget(1, 20)).toBe(0);
    expect(playTarget(7, 20)).toBe(6);
    expect(playTarget(20, 20)).toBe(19);
    // A save from a build with more levels, or a damaged one.
    expect(playTarget(99, 20)).toBe(19);
    expect(playTarget(0, 20)).toBe(0);
    expect(playTarget(NaN, 20)).toBe(0);
    expect(playTarget(3, 1)).toBe(0);
  });

  it('the web demo is zone 1 only; the native app and other builds are the full game', () => {
    expect(demoLevelCount(TWENTY, false, false)).toBe(20);
    expect(demoLevelCount(TWENTY, true, false)).toBe(5);
    expect(demoLevelCount(TWENTY, true, true)).toBe(20);
    expect(demoLevelCount(TWENTY, false, true)).toBe(20);
    expect(demoLevelCount(TWENTY.slice(0, 3), true, false)).toBe(3);
    expect(demoLevelCount([], true, false)).toBe(0);
    // A save with later zones unlocked still can't launch them.
    const n = demoLevelCount(TWENTY, true, false);
    expect(playTarget(20, n)).toBe(4);
    expect(isLevelUnlocked(4, 20, n)).toBe(true);
    expect(isLevelUnlocked(5, 20, n)).toBe(false);
  });

  it('locks levels past the unlocked count', () => {
    expect(isLevelUnlocked(0, 1, 20)).toBe(true);
    expect(isLevelUnlocked(1, 1, 20)).toBe(false);
    expect(isLevelUnlocked(19, 99, 20)).toBe(true);
    expect(unlockedCount(99, 20)).toBe(20);
  });

  it('NEXT goes to the following level, and the last level ends the campaign', () => {
    expect(afterClear(0, 20)).toEqual({ kind: 'next', levelIndex: 1 });
    expect(afterClear(18, 20)).toEqual({ kind: 'next', levelIndex: 19 });
    expect(afterClear(19, 20)).toEqual({ kind: 'victory' });
    expect(afterClear(0, 1)).toEqual({ kind: 'victory' });
  });

  it('debug saves survive normalization; `all` unlocks everything with 3 stars', () => {
    const fresh = debugSave('fresh', TWENTY);
    expect(fresh).toEqual(createDefaultSave());
    const all = debugSave('all', TWENTY);
    expect(normalize(JSON.parse(JSON.stringify(all)))).toEqual(all);
    expect(all.progress.unlocked).toBe(20);
    expect(totalStars(all, TWENTY)).toBe(60);
    expect(totalStars(fresh, TWENTY)).toBe(0);
  });
});

describe('results', () => {
  it('first clear: any score is a new best', () => {
    const s = summarizeResult(undefined, 1234.9, 2);
    expect(s).toMatchObject({
      score: 1234,
      stars: 2,
      best: 1234,
      prevBest: 0,
      bestStars: 2,
      newBest: true,
      firstClear: true,
    });
  });

  it('a worse replay keeps the old best and the old stars', () => {
    const s = summarizeResult({ best: 5000, stars: 3, clears: 2 }, 3000, 1);
    expect(s).toMatchObject({ best: 5000, bestStars: 3, stars: 1, newBest: false });
    expect(s.firstClear).toBe(false);
  });

  it('a better replay raises both', () => {
    const s = summarizeResult({ best: 5000, stars: 1, clears: 1 }, 5001, 3);
    expect(s).toMatchObject({ best: 5001, prevBest: 5000, bestStars: 3, newBest: true });
  });

  it('equal score is not a new best; bad input is repaired', () => {
    expect(summarizeResult({ best: 5000, stars: 1, clears: 1 }, 5000, 1).newBest).toBe(false);
    expect(summarizeResult(undefined, NaN, 7)).toMatchObject({ score: 0, stars: 3 });
    expect(summarizeResult(undefined, -5, -1)).toMatchObject({ score: 0, stars: 0 });
  });

  it('counts up to the score and lands stars one at a time', () => {
    expect(countUp(1000, -1, 1)).toBe(0);
    expect(countUp(1000, 0.5, 1)).toBeGreaterThan(500);
    expect(countUp(1000, 1, 1)).toBe(1000);
    expect(starsShown(3, 0.1, 0.4, 0.3)).toBe(0);
    expect(starsShown(3, 0.4, 0.4, 0.3)).toBe(1);
    expect(starsShown(3, 0.75, 0.4, 0.3)).toBe(2);
    expect(starsShown(2, 9, 0.4, 0.3)).toBe(2);
  });

  it('groups score digits', () => {
    expect(formatScore(0)).toBe('0');
    expect(formatScore(999)).toBe('999');
    expect(formatScore(12345)).toBe('12,345');
    expect(formatScore(1234567)).toBe('1,234,567');
  });
});

describe('settings', () => {
  const music = SLIDERS[0] as (typeof SLIDERS)[number];

  it('volumes have five steps', () => {
    expect(pipTotal(music)).toBe(5);
    expect(pipTotal(SLIDERS[1] as (typeof SLIDERS)[number])).toBe(5);
  });

  it('snaps and clamps slider values', () => {
    expect(snapSetting(music, 0.6 + 0.2)).toBe(0.8);
    expect(snapSetting(music, 1.2)).toBe(1);
    expect(snapSetting(music, -1)).toBe(0);
  });

  it('steps an off-grid value to the next grid line, not past it', () => {
    expect(stepSetting(music, 0.7, 1)).toBe(0.8);
    expect(stepSetting(music, 0.7, -1)).toBe(0.6);
    expect(stepSetting(music, 0.8, 1)).toBe(1);
    expect(stepSetting(music, 1, 1)).toBe(1);
    expect(stepSetting(music, 0.2, -1)).toBe(0);
    expect(stepSetting(music, 0, -1)).toBe(0);
  });

  it('lights pips for a value', () => {
    expect(pipCount(music, 0)).toBe(0);
    expect(pipCount(music, 0.05)).toBe(1);
    expect(pipCount(music, 0.6)).toBe(3);
    expect(pipCount(music, 1)).toBe(5);
  });

  it('cycles plasma quality both ways and maps auto to high', () => {
    expect(cycleQuality('auto', 1)).toBe('high');
    expect(cycleQuality('low', 1)).toBe('auto');
    expect(cycleQuality('auto', -1)).toBe('low');
    expect(resolveQuality('auto')).toBe('high');
    expect(resolveQuality('low')).toBe('low');
  });
});

describe('keys', () => {
  it('maps WASD to nav directions', () => {
    expect(wasdNav('KeyW')).toEqual([0, -1]);
    expect(wasdNav('KeyD')).toEqual([1, 0]);
    expect(wasdNav('KeyQ')).toBeNull();
  });
});
