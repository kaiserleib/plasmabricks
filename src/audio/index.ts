import type { EventBus, GameEvents } from '../engine/events';
import { resume, suspend } from './audio';
import * as music from './music';
import { playAt } from './sfx';

export {
  getVolume,
  installAudio,
  isMuted,
  perceptualGain,
  setMuted,
  setVolume,
  unlock as unlockAudio,
  type Bus,
} from './audio';

/** Game pause: the song holds its place and goes quiet; UI sounds keep playing. */
export function suspendAudio(): void {
  suspend();
  music.setPaused(true);
}

export function resumeAudio(): void {
  resume();
  music.setPaused(false);
}
export { activeVoices, play as playSfx, playAt as playSfxAt, type PlayOpts } from './sfx';
export { SFX_IDS, type SfxId } from './presets';
export { SONG_IDS } from './songs';
export { currentSong, fadeTo, playSong, stop as stopMusic } from './music';

/**
 * Subscribes audio to a world's events: every `sfx` event plays its preset
 * (panned by `x`) and `songRequested` switches the music. Returns an
 * unsubscribe function; clearing the bus also detaches it.
 */
export function attachAudio(events: EventBus<GameEvents>): () => void {
  const offs = [
    events.on('sfx', (e) => {
      playAt(e.id, e.x);
    }),
    events.on('songRequested', (e) => music.playSong(e.id)),
  ];
  return () => {
    for (const off of offs) off();
  };
}
