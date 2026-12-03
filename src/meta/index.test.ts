import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../content/levels';
import { createWebPlatform, platform, setPlatform, type Lifecycle } from '../platform';
import { MemoryStorage } from '../platform/web/storage';
import {
  CORRUPT_BACKUP_KEY,
  DEFAULT_SETTINGS,
  SAVE_DEBOUNCE_MS,
  SAVE_KEY,
  addStats,
  createDefaultSave,
  flushSave,
  getSave,
  getSettings,
  loadSave,
  onSaveChange,
  recordLevelResult,
  resetSave,
  resetSaveForTests,
  updateSettings,
  useMemorySave,
  type SaveData,
} from './index';

async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

let mem: MemoryStorage;
let pauseCbs: Set<() => void>;
const original = platform;

function stored(): SaveData {
  return JSON.parse(mem.data.get(SAVE_KEY) as string) as SaveData;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  mem = new MemoryStorage();
  pauseCbs = new Set();
  const lifecycle: Lifecycle = {
    onPause(cb) {
      pauseCbs.add(cb);
      return () => pauseCbs.delete(cb);
    },
    onResume: () => () => {},
  };
  setPlatform({ ...createWebPlatform(), storage: mem, lifecycle });
});

afterEach(() => {
  vi.useRealTimers();
  resetSaveForTests();
  setPlatform(original);
});

describe('before loadSave', () => {
  it('reads defaults and accepts changes without touching storage', async () => {
    expect(getSave()).toEqual(createDefaultSave());
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
    updateSettings({ haptics: false });
    expect(getSettings().haptics).toBe(false);
    vi.advanceTimersByTime(1000);
    await flush();
    expect(mem.data.size).toBe(0);
  });
});

describe('loadSave', () => {
  it('reads from platform.storage under plasmabricks.save', async () => {
    const save = createDefaultSave();
    save.progress.unlocked = 5;
    save.settings.plasmaQuality = 'low';
    await mem.set('plasmabricks.save', JSON.stringify(save));
    await loadSave();
    expect(getSave()).toEqual(save);
    expect(getSettings().plasmaQuality).toBe('low');
  });

  it('gives defaults on first run and writes nothing', async () => {
    await loadSave();
    expect(getSave()).toEqual(createDefaultSave());
    expect(mem.data.size).toBe(0);
  });

  it('keeps a corrupt blob under .corrupt and starts from defaults', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await mem.set(SAVE_KEY, '{{{');
    await loadSave();
    expect(getSave()).toEqual(createDefaultSave());
    expect(mem.data.get(CORRUPT_BACKUP_KEY)).toBe('{{{');
    expect(stored()).toEqual(createDefaultSave());
    warn.mockRestore();
  });

  it('debounces writes and flushes them on lifecycle pause', async () => {
    await loadSave();
    expect(pauseCbs.size).toBe(1);
    const setSpy = vi.spyOn(mem, 'set');

    updateSettings({ musicVolume: 0.2 });
    addStats({ runs: 1 });
    vi.advanceTimersByTime(SAVE_DEBOUNCE_MS - 1);
    await flush();
    expect(setSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await flush();
    expect(setSpy).toHaveBeenCalledTimes(1);
    expect(stored().settings.musicVolume).toBe(0.2);
    expect(stored().stats.runs).toBe(1);

    addStats({ bricksBroken: 12 });
    pauseCbs.forEach((cb) => cb());
    await flush();
    expect(setSpy).toHaveBeenCalledTimes(2);
    expect(stored().stats.bricksBroken).toBe(12);

    // Nothing pending: a second pause writes nothing.
    pauseCbs.forEach((cb) => cb());
    await flush();
    expect(setSpy).toHaveBeenCalledTimes(2);
  });

  it('flushSave writes pending changes now', async () => {
    await loadSave();
    addStats({ runs: 3 });
    await flushSave();
    expect(stored().stats.runs).toBe(3);
  });

  it('survives a reload', async () => {
    await loadSave();
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 900, stars: 2, campaignLength: 20 });
    updateSettings({ sfxVolume: 0.3 });
    await flushSave();
    resetSaveForTests();
    expect(getSave()).toEqual(createDefaultSave());
    await loadSave();
    expect(getSave().progress).toEqual({
      unlocked: 2,
      levels: { a: { best: 900, stars: 2, clears: 1 } },
    });
    expect(getSettings().sfxVolume).toBe(0.3);
  });

  it('calling it again does not leave a second pause hook behind', async () => {
    await loadSave();
    await loadSave();
    expect(pauseCbs.size).toBe(1);
  });
});

describe('updateSettings', () => {
  beforeEach(() => useMemorySave());

  it('merges a partial patch', () => {
    const next = updateSettings({ musicVolume: 0.1, plasmaQuality: 'high' });
    expect(next).toEqual({ ...DEFAULT_SETTINGS, musicVolume: 0.1, plasmaQuality: 'high' });
    expect(getSettings()).toBe(next);
    expect(getSave().settings).toBe(next);
  });

  it('repairs out-of-range and malformed values', () => {
    updateSettings({ musicVolume: 0.4 });
    updateSettings({
      musicVolume: NaN,
      sfxVolume: 7,
      stickOpacity: -2,
      plasmaQuality: 'max' as never,
    });
    expect(getSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      // A value that can't be read falls back to the default, not the previous value.
      musicVolume: DEFAULT_SETTINGS.musicVolume,
      sfxVolume: 1,
      stickOpacity: 0,
    });
  });

  it('does not mutate the previous save object', () => {
    const before = getSave();
    updateSettings({ haptics: false });
    expect(before.settings.haptics).toBe(true);
    expect(getSave()).not.toBe(before);
    expect(DEFAULT_SETTINGS.haptics).toBe(true);
  });
});

describe('recordLevelResult', () => {
  beforeEach(() => useMemorySave());

  it('stores the first result and unlocks the next level', () => {
    const rec = recordLevelResult({
      levelId: 'z1-1',
      levelIndex: 0,
      score: 1500,
      stars: 2,
      campaignLength: 20,
    });
    expect(rec).toEqual({ best: 1500, stars: 2, clears: 1 });
    expect(getSave().progress).toEqual({ unlocked: 2, levels: { 'z1-1': rec } });
  });

  it('keeps the best score and the best stars independently', () => {
    const base = { levelId: 'a', levelIndex: 0, campaignLength: 20 };
    recordLevelResult({ ...base, score: 1000, stars: 3 });
    recordLevelResult({ ...base, score: 2000, stars: 1 });
    expect(getSave().progress.levels.a).toEqual({ best: 2000, stars: 3, clears: 2 });
    recordLevelResult({ ...base, score: 500, stars: 2 });
    expect(getSave().progress.levels.a).toEqual({ best: 2000, stars: 3, clears: 3 });
  });

  it('bumps unlocked to levelIndex + 2 and never lowers it', () => {
    recordLevelResult({ levelId: 'e', levelIndex: 4, score: 1, stars: 1, campaignLength: 20 });
    expect(getSave().progress.unlocked).toBe(6);
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 1, stars: 1, campaignLength: 20 });
    expect(getSave().progress.unlocked).toBe(6);
  });

  it('caps unlocked at the campaign length passed in', () => {
    recordLevelResult({ levelId: 's', levelIndex: 18, score: 1, stars: 1, campaignLength: 20 });
    expect(getSave().progress.unlocked).toBe(20);
    recordLevelResult({ levelId: 't', levelIndex: 19, score: 1, stars: 1, campaignLength: 20 });
    expect(getSave().progress.unlocked).toBe(20);
  });

  it('reads the campaign length from content/levels by default', () => {
    recordLevelResult({ levelId: 'x', levelIndex: LEVELS.length + 5, score: 1, stars: 1 });
    expect(getSave().progress.unlocked).toBe(LEVELS.length);
  });

  it('a shorter campaign does not pull back earlier progress', () => {
    useMemorySave({ ...createDefaultSave(), progress: { unlocked: 12, levels: {} } });
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 1, stars: 1, campaignLength: 3 });
    expect(getSave().progress.unlocked).toBe(12);
  });

  it('sanitises score and stars', () => {
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 99.9, stars: 7, campaignLength: 20 });
    expect(getSave().progress.levels.a).toEqual({ best: 99, stars: 3, clears: 1 });
    recordLevelResult({ levelId: 'b', levelIndex: 1, score: NaN, stars: -1, campaignLength: 20 });
    expect(getSave().progress.levels.b).toEqual({ best: 0, stars: 0, clears: 1 });
  });

  it('leaves other levels alone', () => {
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 10, stars: 1, campaignLength: 20 });
    recordLevelResult({ levelId: 'b', levelIndex: 1, score: 20, stars: 2, campaignLength: 20 });
    expect(getSave().progress.levels).toEqual({
      a: { best: 10, stars: 1, clears: 1 },
      b: { best: 20, stars: 2, clears: 1 },
    });
  });
});

describe('addStats', () => {
  beforeEach(() => useMemorySave());

  it('adds counters and keeps the best combo', () => {
    addStats({ bricksBroken: 30, runs: 1, bestCombo: 12 });
    const stats = addStats({ bricksBroken: 5, bestCombo: 4 });
    expect(stats).toEqual({ bricksBroken: 35, runs: 1, bestCombo: 12 });
    expect(addStats({ bestCombo: 20 }).bestCombo).toBe(20);
    expect(getSave().stats).toEqual({ bricksBroken: 35, runs: 1, bestCombo: 20 });
  });

  it('ignores negative and non-finite deltas', () => {
    addStats({ bricksBroken: 10, runs: 2 });
    addStats({ bricksBroken: -4, runs: NaN, bestCombo: Infinity });
    expect(getSave().stats).toEqual({ bricksBroken: 10, runs: 2, bestCombo: 0 });
  });
});

describe('onSaveChange', () => {
  it('fires on load and on every change', async () => {
    const fn = vi.fn();
    onSaveChange(fn);
    await loadSave();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith(getSave());
    updateSettings({ haptics: false });
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 1, stars: 1 });
    addStats({ runs: 1 });
    expect(fn).toHaveBeenCalledTimes(4);
    expect(fn).toHaveBeenLastCalledWith(getSave());
    await resetSave();
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it('stops after unsubscribe', () => {
    useMemorySave();
    const fn = vi.fn();
    const off = onSaveChange(fn);
    addStats({ runs: 1 });
    off();
    addStats({ runs: 1 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('fires when switching to a memory save and on loadSave in memory mode', async () => {
    const fn = vi.fn();
    onSaveChange(fn);
    useMemorySave();
    expect(fn).toHaveBeenCalledTimes(1);
    await loadSave();
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('resetSave', () => {
  it('returns everything to defaults and stores it right away', async () => {
    await loadSave();
    updateSettings({ haptics: false });
    recordLevelResult({ levelId: 'a', levelIndex: 0, score: 50, stars: 3, campaignLength: 20 });
    addStats({ runs: 9 });
    await flushSave();
    await resetSave();
    expect(getSave()).toEqual(createDefaultSave());
    expect(stored()).toEqual(createDefaultSave());
  });
});

describe('useMemorySave', () => {
  it('starts from defaults and never touches platform storage', async () => {
    const save = createDefaultSave();
    save.progress.unlocked = 8;
    await mem.set(SAVE_KEY, JSON.stringify(save));
    const before = mem.data.get(SAVE_KEY);

    useMemorySave();
    await loadSave();
    expect(getSave()).toEqual(createDefaultSave());
    expect(pauseCbs.size).toBe(0);
    addStats({ runs: 1 });
    await resetSave();
    vi.advanceTimersByTime(1000);
    await flush();
    expect(mem.data.get(SAVE_KEY)).toBe(before);
    expect(mem.data.size).toBe(1);
  });

  it('starts from the save passed in, and loadSave keeps it', async () => {
    const save = createDefaultSave();
    save.progress.unlocked = 20;
    save.progress.levels.a = { best: 5, stars: 3, clears: 1 };
    useMemorySave(save);
    await loadSave();
    expect(getSave()).toEqual(save);
    // A copy: later changes don't write through to the caller's object.
    addStats({ runs: 1 });
    expect(save.stats.runs).toBe(0);
  });

  it('repairs the save passed in', () => {
    useMemorySave({ progress: { unlocked: -3 } } as unknown as SaveData);
    expect(getSave()).toEqual(createDefaultSave());
  });

  it('replaces a loaded platform save and drops its pending write', async () => {
    await loadSave();
    addStats({ runs: 1 });
    useMemorySave();
    expect(pauseCbs.size).toBe(0);
    vi.advanceTimersByTime(1000);
    await flush();
    expect(mem.data.size).toBe(0);
  });
});

describe('import', () => {
  it('has no DOM access at import time', () => {
    // This file runs in the node environment: importing ./index above would have thrown.
    expect(typeof document).toBe('undefined');
  });
});
