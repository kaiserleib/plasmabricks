// App-wide save API. Boot calls `loadSave()` once; everything else is synchronous.
// Until then (and in tests) the save lives in memory, so reads and writes never throw.
import { LEVELS } from '../content/levels';
import { platform } from '../platform';
import { MemoryStorage } from '../platform/web/storage';
import { SaveStore } from './save';
import {
  createDefaultSave,
  normalize,
  normalizeSettings,
  normalizeStars,
  type LevelRecord,
  type SaveData,
  type SaveStats,
  type Settings,
} from './schema';

export * from './schema';
export { CORRUPT_BACKUP_KEY, SAVE_DEBOUNCE_MS, SAVE_KEY, SaveStore } from './save';
export type { SaveStoreOptions } from './save';

export interface LevelResult {
  levelId: string;
  /** Zero-based position in the campaign. */
  levelIndex: number;
  score: number;
  stars: number;
  /** Defaults to the number of levels in `content/levels`. */
  campaignLength?: number;
}

const listeners = new Set<(save: SaveData) => void>();
let store = attach(new SaveStore(new MemoryStorage()));
/** Set by `useMemorySave`: `loadSave` then leaves platform storage alone. */
let memoryMode = false;

function attach(next: SaveStore): SaveStore {
  next.onChange((save) => {
    for (const cb of listeners) cb(save);
  });
  return next;
}

function swap(next: SaveStore): void {
  store.dispose();
  store = attach(next);
}

/**
 * Reads the save from `platform.storage` and flushes pending writes on
 * `platform.lifecycle.onPause`. Call once at boot, after the platform is selected.
 * Changes made before this resolves are replaced by what was stored.
 */
export async function loadSave(): Promise<void> {
  if (memoryMode) {
    // Still "fires on load", so boot code behaves the same in both modes.
    for (const cb of listeners) cb(store.data);
    return;
  }
  const next = new SaveStore(platform.storage);
  swap(next);
  next.bindLifecycle(platform.lifecycle);
  await next.load();
}

/**
 * Switches to a throwaway in-memory save (tests, `?save=fresh`-style flags), starting from
 * `save` or defaults. Nothing touches platform storage afterwards, even if `loadSave` is called.
 * Listeners stay subscribed and are notified.
 */
export function useMemorySave(save?: SaveData): void {
  memoryMode = true;
  const initial = save ? normalize(save) : createDefaultSave();
  swap(new SaveStore(new MemoryStorage(), {}, initial));
  for (const cb of listeners) cb(initial);
}

/** Current save; defaults before `loadSave` resolves. Treat as immutable: every change makes a new object. */
export function getSave(): Readonly<SaveData> {
  return store.data;
}

export function getSettings(): Readonly<Settings> {
  return store.data.settings;
}

/** Merges `patch` into settings; out-of-range or malformed values are repaired. */
export function updateSettings(patch: Partial<Settings>): Readonly<Settings> {
  const s = store.data;
  store.set({ ...s, settings: normalizeSettings({ ...s.settings, ...patch }) });
  return store.data.settings;
}

/**
 * Records a cleared level: keeps the best score and best stars, counts the clear and
 * unlocks the next level (`unlocked` never drops and never passes the campaign length).
 */
export function recordLevelResult(result: LevelResult): Readonly<LevelRecord> {
  const s = store.data;
  const prev = s.progress.levels[result.levelId];
  const score = Number.isFinite(result.score) ? Math.max(0, Math.floor(result.score)) : 0;
  const stars = normalizeStars(result.stars);
  const rec: LevelRecord = {
    best: Math.max(prev?.best ?? 0, score),
    stars: prev && prev.stars > stars ? prev.stars : stars,
    clears: (prev?.clears ?? 0) + 1,
  };
  const length = Math.max(1, Math.floor(result.campaignLength ?? LEVELS.length));
  const index = Number.isFinite(result.levelIndex) ? Math.floor(result.levelIndex) : 0;
  const unlocked = Math.max(s.progress.unlocked, Math.min(index + 2, length));
  store.set({
    ...s,
    progress: { unlocked, levels: { ...s.progress.levels, [result.levelId]: rec } },
  });
  return rec;
}

/** Adds `bricksBroken` and `runs` to the totals; `bestCombo` keeps the higher value. */
export function addStats(delta: Partial<SaveStats>): Readonly<SaveStats> {
  const s = store.data;
  const add = (n: number | undefined): number =>
    n !== undefined && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  store.set({
    ...s,
    stats: {
      bricksBroken: s.stats.bricksBroken + add(delta.bricksBroken),
      runs: s.stats.runs + add(delta.runs),
      bestCombo: Math.max(s.stats.bestCombo, add(delta.bestCombo)),
    },
  });
  return store.data.stats;
}

/** Fires on load and on every change, and survives `loadSave` / `useMemorySave`. Returns an unsubscribe function. */
export function onSaveChange(fn: (save: Readonly<SaveData>) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Wipes progress, stats and settings back to defaults and stores that right away. */
export function resetSave(): Promise<void> {
  store.set(createDefaultSave());
  return store.saveNow();
}

/** Writes any pending change now. Resolves once stored. */
export function flushSave(): Promise<void> {
  return store.flush();
}

/** Test helper: back to the pre-boot state, with no listeners. */
export function resetSaveForTests(): void {
  listeners.clear();
  memoryMode = false;
  swap(new SaveStore(new MemoryStorage()));
}
