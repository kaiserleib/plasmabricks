// Flow decisions and level-select data as pure functions over the level list and the save.
import { LEVELS, type LevelDef } from '../content/levels';
import { flags } from '../debug/flags';
import { BLUE, CYAN, MINT, ORANGE, PINK, VIOLET, type NeonRamp } from '../gfx/palette';
import { createDefaultSave, type LevelRecord, type SaveData } from '../meta';
import { isNativeRuntime } from '../platform/select';

export interface ZoneInfo {
  name: string;
  accent: NeonRamp;
  /** Second color for gradients. */
  accent2: NeonRamp;
}

const ZONES: Readonly<Record<number, ZoneInfo>> = {
  1: { name: 'SUNSET STRIP', accent: PINK, accent2: ORANGE },
  2: { name: 'CHROME LAGOON', accent: CYAN, accent2: MINT },
  3: { name: 'LASER BAZAAR', accent: VIOLET, accent2: PINK },
  4: { name: 'MIDNIGHT MAINFRAME', accent: MINT, accent2: BLUE },
};

export function zoneInfo(zone: number): ZoneInfo {
  return ZONES[zone] ?? { name: `ZONE ${zone}`, accent: CYAN, accent2: VIOLET };
}

/** The campaign the menus show. */
export function campaign(): readonly LevelDef[] {
  return LEVELS;
}

/** Shown wherever the web demo stops. */
export const DEMO_LINE = 'FULL GAME ON IOS AND ANDROID';

/**
 * How many levels from the start of the campaign can be played: all of them, or only the
 * first zone in the web demo. The native app is the full game whatever the build says.
 */
export function demoLevelCount(
  levels: readonly LevelDef[],
  demo: boolean,
  native: boolean,
): number {
  if (!demo || native) return levels.length;
  const zone = levels[0]?.zone;
  const end = levels.findIndex((l) => l.zone !== zone);
  return end < 0 ? levels.length : end;
}

/** `demoLevelCount` for this build and runtime. Menus pass it where a level count caps play. */
export function playableCount(levels: readonly LevelDef[] = LEVELS): number {
  return demoLevelCount(levels, flags.demo, isNativeRuntime());
}

export interface ZonePage {
  zone: number;
  /** Campaign indices of this zone's levels, in order. */
  levels: number[];
}

/** One page per zone, in order of first appearance. */
export function zonePages(levels: readonly LevelDef[]): ZonePage[] {
  const pages: ZonePage[] = [];
  levels.forEach((l, i) => {
    let p = pages.find((q) => q.zone === l.zone);
    if (!p) pages.push((p = { zone: l.zone, levels: [] }));
    p.levels.push(i);
  });
  return pages;
}

/** The save's `unlocked` isn't capped on load (a newer build may have had more levels). */
export function unlockedCount(unlocked: number, levelCount: number): number {
  const n = Number.isFinite(unlocked) ? Math.floor(unlocked) : 1;
  return Math.max(1, Math.min(n, Math.max(1, levelCount)));
}

export function isLevelUnlocked(index: number, unlocked: number, levelCount: number): boolean {
  return index >= 0 && index < unlockedCount(unlocked, levelCount);
}

/** PLAY continues at the furthest unlocked level; with everything cleared that is the last one. */
export function playTarget(unlocked: number, levelCount: number): number {
  return unlockedCount(unlocked, levelCount) - 1;
}

/** Index of the page holding campaign level `index` (0 when it's on none). */
export function pageOfLevel(pages: readonly ZonePage[], index: number): number {
  const i = pages.findIndex((p) => p.levels.includes(index));
  return i < 0 ? 0 : i;
}

export type AfterClear = { kind: 'next'; levelIndex: number } | { kind: 'victory' };

/** What follows clearing `levelIndex`: the last level ends the campaign. */
export function afterClear(levelIndex: number, levelCount: number): AfterClear {
  return levelIndex + 1 >= levelCount
    ? { kind: 'victory' }
    : { kind: 'next', levelIndex: levelIndex + 1 };
}

export function totalStars(save: Readonly<SaveData>, levels: readonly LevelDef[]): number {
  let n = 0;
  for (const l of levels) n += save.progress.levels[l.id]?.stars ?? 0;
  return n;
}

export type DebugSaveId = 'fresh' | 'all';

export function isDebugSaveId(v: string | null): v is DebugSaveId {
  return v === 'fresh' || v === 'all';
}

/** `?save=` presets: a new player, or everything unlocked with three stars. */
export function debugSave(id: DebugSaveId, levels: readonly LevelDef[] = LEVELS): SaveData {
  const save = createDefaultSave();
  if (id === 'fresh') return save;
  const records: Record<string, LevelRecord> = {};
  levels.forEach((l, i) => {
    records[l.id] = { best: Math.max(l.starScore ?? 0, 4000) + i * 250, stars: 3, clears: 1 };
  });
  save.progress = { unlocked: Math.max(1, levels.length), levels: records };
  save.stats = { bricksBroken: levels.length * 60, runs: levels.length, bestCombo: 16 };
  return save;
}
