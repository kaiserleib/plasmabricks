import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SAVE_VERSION,
  SaveFormatError,
  createDefaultSave,
  normalize,
  normalizeSettings,
  parseSave,
  serializeSave,
} from './schema';

describe('defaults', () => {
  it('matches the v1 schema', () => {
    expect(createDefaultSave()).toEqual({
      version: 1,
      settings: {
        musicVolume: 0.7,
        sfxVolume: 0.8,
        haptics: true,
        stickOpacity: 0.5,
        stickRadiusScale: 1,
        plasmaQuality: 'auto',
      },
      progress: { unlocked: 1, levels: {} },
      stats: { bricksBroken: 0, runs: 0, bestCombo: 0 },
    });
  });

  it('hands out independent objects', () => {
    const a = createDefaultSave();
    a.settings.haptics = false;
    a.progress.levels.x = { best: 1, stars: 1, clears: 1 };
    expect(createDefaultSave().settings.haptics).toBe(true);
    expect(createDefaultSave().progress.levels).toEqual({});
    expect(DEFAULT_SETTINGS.haptics).toBe(true);
  });
});

describe('normalize', () => {
  it('round-trips a valid save', () => {
    const save = createDefaultSave();
    save.settings.plasmaQuality = 'low';
    save.settings.musicVolume = 0.25;
    save.progress.unlocked = 7;
    save.progress.levels['z1-1'] = { best: 1200, stars: 3, clears: 2 };
    save.stats = { bricksBroken: 99, runs: 4, bestCombo: 17 };
    expect(parseSave(serializeSave(save))).toEqual(save);
  });

  it('turns anything that is not an object into defaults', () => {
    for (const v of [null, undefined, 3, 'x', [], true]) {
      expect(normalize(v)).toEqual(createDefaultSave());
    }
  });

  it('repairs settings field by field', () => {
    const s = normalizeSettings({
      musicVolume: 2,
      sfxVolume: -1,
      haptics: 'yes',
      stickOpacity: NaN,
      stickRadiusScale: 0,
      plasmaQuality: 'ultra',
    });
    expect(s).toEqual({
      musicVolume: 1,
      sfxVolume: 0,
      haptics: true,
      stickOpacity: 0.5,
      stickRadiusScale: 0.5,
      plasmaQuality: 'auto',
    });
    expect(normalizeSettings({ haptics: false, plasmaQuality: 'high' })).toEqual({
      ...DEFAULT_SETTINGS,
      haptics: false,
      plasmaQuality: 'high',
    });
    expect(normalizeSettings({ stickRadiusScale: 9 }).stickRadiusScale).toBe(2);
    expect(normalizeSettings({ stickRadiusScale: '1.5' }).stickRadiusScale).toBe(1);
    expect(normalizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps the good fields next to bad ones', () => {
    const save = normalize({
      version: 1,
      settings: { musicVolume: 0.1, sfxVolume: 'loud' },
      progress: { unlocked: 4, levels: 'none' },
      stats: { bricksBroken: 10, runs: -3, bestCombo: null },
    });
    expect(save.settings.musicVolume).toBe(0.1);
    expect(save.settings.sfxVolume).toBe(0.8);
    expect(save.progress).toEqual({ unlocked: 4, levels: {} });
    expect(save.stats).toEqual({ bricksBroken: 10, runs: 0, bestCombo: 0 });
  });

  it('repairs progress', () => {
    expect(normalize({ progress: { unlocked: 0 } }).progress.unlocked).toBe(1);
    expect(normalize({ progress: { unlocked: -5 } }).progress.unlocked).toBe(1);
    expect(normalize({ progress: { unlocked: 3.9 } }).progress.unlocked).toBe(3);
    expect(normalize({ progress: { unlocked: Infinity } }).progress.unlocked).toBe(1);
    expect(normalize({ progress: [] }).progress).toEqual({ unlocked: 1, levels: {} });
  });

  it('repairs level records and drops broken or empty ones', () => {
    const { levels } = normalize({
      progress: {
        levels: {
          a: { best: 500.7, stars: 9, clears: 2 },
          b: { best: 'x', stars: 2, clears: -1 },
          c: { best: 0, stars: 0, clears: 0 },
          d: 'junk',
          e: null,
          f: { best: 10, stars: 1.5, clears: 1, extra: true },
        },
      },
    }).progress;
    expect(levels).toEqual({
      a: { best: 500, stars: 3, clears: 2 },
      b: { best: 0, stars: 2, clears: 0 },
      f: { best: 10, stars: 1, clears: 1 },
    });
  });

  it('keeps unknown level ids', () => {
    const save = normalize({ progress: { levels: { future: { best: 1, stars: 1, clears: 1 } } } });
    expect(save.progress.levels.future).toEqual({ best: 1, stars: 1, clears: 1 });
  });

  it('ignores a __proto__ level id', () => {
    const save = parseSave('{"progress":{"levels":{"__proto__":{"best":5,"stars":1,"clears":1}}}}');
    expect(Object.keys(save.progress.levels)).toEqual([]);
    expect(Object.getPrototypeOf(save.progress.levels)).toBe(Object.prototype);
  });

  it('drops unknown fields everywhere', () => {
    const save = normalize({
      version: 1,
      salvage: 100,
      settings: { ...DEFAULT_SETTINGS, screenShake: 'full' },
      progress: { unlocked: 2, levels: {}, cheats: true },
      stats: { bricksBroken: 1, runs: 1, bestCombo: 1, kills: 4 },
    });
    expect(Object.keys(save).sort()).toEqual(['progress', 'settings', 'stats', 'version']);
    expect(Object.keys(save.settings).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
    expect(Object.keys(save.progress).sort()).toEqual(['levels', 'unlocked']);
    expect(Object.keys(save.stats).sort()).toEqual(['bestCombo', 'bricksBroken', 'runs']);
  });

  it('always writes the current version', () => {
    expect(normalize({}).version).toBe(SAVE_VERSION);
    expect(normalize({ version: 'x' }).version).toBe(SAVE_VERSION);
  });
});

describe('parseSave', () => {
  it('throws SaveFormatError on invalid JSON', () => {
    expect(() => parseSave('{nope')).toThrow(SaveFormatError);
    expect(() => parseSave('')).toThrow(SaveFormatError);
  });

  it('throws SaveFormatError when the blob is not an object', () => {
    for (const json of ['null', '42', '"save"', '[]', 'true']) {
      expect(() => parseSave(json)).toThrow(SaveFormatError);
    }
  });

  it('repairs an object with missing sections instead of throwing', () => {
    expect(parseSave('{}')).toEqual(createDefaultSave());
  });

  it('keeps what it understands from a newer version', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const save = parseSave(
      JSON.stringify({ version: 99, progress: { unlocked: 5 }, newThing: { a: 1 } }),
    );
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.progress.unlocked).toBe(5);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
