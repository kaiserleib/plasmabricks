// Persistent save format. Pure data + validation; no I/O.

export const SAVE_VERSION = 1;

export type PlasmaQuality = 'auto' | 'high' | 'low';
export type Stars = 0 | 1 | 2 | 3;

export const STICK_RADIUS_SCALE_MIN = 0.5;
export const STICK_RADIUS_SCALE_MAX = 2;

export interface Settings {
  /** Volume 0..1. */
  musicVolume: number;
  /** Volume 0..1. */
  sfxVolume: number;
  haptics: boolean;
  /** Virtual stick alpha 0..1. */
  stickOpacity: number;
  /** Multiplier on the stick's base radius. */
  stickRadiusScale: number;
  plasmaQuality: PlasmaQuality;
}

/** Per-level progress, keyed by level id. */
export interface LevelRecord {
  /** Best score on this level. */
  best: number;
  /** Best star rating on this level. */
  stars: Stars;
  clears: number;
}

export interface Progress {
  /** Number of campaign levels unlocked, counted from the first. At least 1. */
  unlocked: number;
  /** Missing = never cleared. Unknown ids are kept so an older build can't erase newer progress. */
  levels: Record<string, LevelRecord>;
}

export interface SaveStats {
  bricksBroken: number;
  runs: number;
  bestCombo: number;
}

export interface SaveData {
  version: number;
  settings: Settings;
  progress: Progress;
  stats: SaveStats;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  musicVolume: 0.7,
  sfxVolume: 0.8,
  haptics: true,
  stickOpacity: 0.5,
  stickRadiusScale: 1,
  plasmaQuality: 'auto',
});

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    progress: { unlocked: 1, levels: {} },
    stats: { bricksBroken: 0, runs: 0, bestCombo: 0 },
  };
}

export class SaveFormatError extends Error {}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function count(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function clamped(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

export function normalizeStars(v: unknown): Stars {
  return Math.min(3, count(v, 0)) as Stars;
}

export function normalizeSettings(v: unknown): Settings {
  const s = isObj(v) ? v : {};
  const d = DEFAULT_SETTINGS;
  return {
    musicVolume: clamped(s.musicVolume, d.musicVolume, 0, 1),
    sfxVolume: clamped(s.sfxVolume, d.sfxVolume, 0, 1),
    haptics: typeof s.haptics === 'boolean' ? s.haptics : d.haptics,
    stickOpacity: clamped(s.stickOpacity, d.stickOpacity, 0, 1),
    stickRadiusScale: clamped(
      s.stickRadiusScale,
      d.stickRadiusScale,
      STICK_RADIUS_SCALE_MIN,
      STICK_RADIUS_SCALE_MAX,
    ),
    plasmaQuality:
      s.plasmaQuality === 'auto' || s.plasmaQuality === 'high' || s.plasmaQuality === 'low'
        ? s.plasmaQuality
        : d.plasmaQuality,
  };
}

function normalizeLevels(v: unknown): Record<string, LevelRecord> {
  const out: Record<string, LevelRecord> = {};
  if (!isObj(v)) return out;
  for (const [id, rec] of Object.entries(v)) {
    // Assigning `__proto__` would set the prototype instead of a key.
    if (!isObj(rec) || id === '__proto__') continue;
    const best = count(rec.best, 0);
    const stars = normalizeStars(rec.stars);
    const clears = count(rec.clears, 0);
    if (best > 0 || stars > 0 || clears > 0) out[id] = { best, stars, clears };
  }
  return out;
}

/** Coerces any object into a valid SaveData: bad fields defaulted, unknown fields dropped. */
export function normalize(raw: unknown): SaveData {
  const r = isObj(raw) ? raw : {};
  const progress = isObj(r.progress) ? r.progress : {};
  const stats = isObj(r.stats) ? r.stats : {};
  return {
    version: SAVE_VERSION,
    settings: normalizeSettings(r.settings),
    progress: {
      // Not capped to the campaign length here: a build with fewer levels must not erase progress.
      unlocked: Math.max(1, count(progress.unlocked, 1)),
      levels: normalizeLevels(progress.levels),
    },
    stats: {
      bricksBroken: count(stats.bricksBroken, 0),
      runs: count(stats.runs, 0),
      bestCombo: count(stats.bestCombo, 0),
    },
  };
}

/**
 * Parses a stored blob. Throws SaveFormatError on invalid JSON or a non-object;
 * the caller treats that as corruption. Anything else is repaired field by field.
 */
export function parseSave(json: string): SaveData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new SaveFormatError(`Invalid JSON: ${(e as Error).message}`);
  }
  if (!isObj(raw)) throw new SaveFormatError('Not a save object');
  if (typeof raw.version === 'number' && raw.version > SAVE_VERSION) {
    // A newer build wrote this; keep what we understand rather than wiping progress.
    console.warn(`Save version ${raw.version} read by a v${SAVE_VERSION} build`);
  }
  return normalize(raw);
}

export function serializeSave(save: SaveData): string {
  return JSON.stringify(save);
}
