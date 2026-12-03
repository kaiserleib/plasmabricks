import { setVolume } from '../audio';
import { setHapticsEnabled } from '../gfx/fx';
import { setPlasmaQuality } from '../gfx/plasma';
import type { Settings } from '../meta';
import { resolveQuality } from './settings';

/** Pushes saved settings into the mixer, fx and plasma renderer; main.ts calls it on every save change. */
export function applySettings(s: Readonly<Settings>): void {
  setVolume('music', s.musicVolume);
  setVolume('sfx', s.sfxVolume);
  setHapticsEnabled(s.haptics);
  setPlasmaQuality(resolveQuality(s.plasmaQuality));
}
