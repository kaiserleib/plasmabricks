import type { PlasmaQuality } from '../meta';

export type SliderKey = 'musicVolume' | 'sfxVolume' | 'stickOpacity';

export interface SliderDef {
  key: SliderKey;
  label: string;
  min: number;
  max: number;
  step: number;
}

export const SLIDERS: readonly SliderDef[] = [
  { key: 'musicVolume', label: 'MUSIC', min: 0, max: 1, step: 0.2 },
  { key: 'sfxVolume', label: 'SFX', min: 0, max: 1, step: 0.2 },
  { key: 'stickOpacity', label: 'STICK', min: 0, max: 1, step: 0.2 },
];

export function sliderDef(id: string): SliderDef | undefined {
  return SLIDERS.find((d) => d.key === id);
}

/** Snaps to the slider's step grid and clamps; rounding keeps 0.6 + 0.2 from drifting. */
export function snapSetting(def: SliderDef, v: number): number {
  const n = Math.round((v - def.min) / def.step);
  const out = def.min + n * def.step;
  return Math.round(Math.min(def.max, Math.max(def.min, out)) * 100) / 100;
}

/**
 * One step up or down from `v`. A value between grid lines (the 0.7 default on a 0.2
 * grid) moves to the nearest line in that direction rather than jumping past it.
 */
export function stepSetting(def: SliderDef, v: number, dir: number): number {
  const pos = (v - def.min) / def.step;
  const n = dir > 0 ? Math.floor(pos + 1e-6) + 1 : Math.ceil(pos - 1e-6) - 1;
  return snapSetting(def, def.min + n * def.step);
}

/** Pips in a slider (one per step). */
export function pipTotal(def: SliderDef): number {
  return Math.round((def.max - def.min) / def.step);
}

/** Lit pips for a value; anything above the minimum lights at least one. */
export function pipCount(def: SliderDef, v: number): number {
  const n = Math.round((v - def.min) / def.step);
  return Math.min(pipTotal(def), v > def.min ? Math.max(1, n) : 0);
}

const QUALITIES: readonly PlasmaQuality[] = ['auto', 'high', 'low'];

export function cycleQuality(q: PlasmaQuality, dx: number): PlasmaQuality {
  const i = Math.max(0, QUALITIES.indexOf(q));
  return QUALITIES[(i + dx + QUALITIES.length * 2) % QUALITIES.length] as PlasmaQuality;
}

/** What the renderer runs for a saved choice. `auto` starts high; main.ts lowers it if frames run slow. */
export function resolveQuality(q: PlasmaQuality): 'high' | 'low' {
  return q === 'low' ? 'low' : 'high';
}
