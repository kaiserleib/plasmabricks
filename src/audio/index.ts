import type { EventBus, GameEvents } from '../engine/events';
import { resume, suspend } from './audio';
import * as jet from './jet';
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
  jet.setPaused(true);
}

export function resumeAudio(): void {
  resume();
  music.setPaused(false);
  jet.setPaused(false);
}
export { activeVoices, play as playSfx, playAt as playSfxAt, type PlayOpts } from './sfx';
export { isActive as isJetActive, jetParams, setEmit as setJetEmit } from './jet';
export { pentatonicPitch, SFX_IDS, type SfxId } from './presets';
export { SONG_IDS } from './songs';
export { currentSong, fadeTo, playSong, stop as stopMusic } from './music';

/**
 * Subscribes audio to a world's events: every `sfx` event plays its preset
 * (panned by `x`, scaled by `pitch`), `plasmaChanged` drives the jet whoosh
 * and `songRequested` switches the music. Returns an unsubscribe function that
 * also silences the whoosh. Clearing the bus detaches the listeners but can't
 * tell audio about it, so call the unsubscribe first.
 */
export function attachAudio(events: EventBus<GameEvents>): () => void {
  const offs = [
    events.on('sfx', (e) => {
      playAt(e.id, e.x, e.pitch);
    }),
    events.on('plasmaChanged', (e) => jet.setEmit(e.emit)),
    events.on('songRequested', (e) => music.playSong(e.id)),
  ];
  return () => {
    for (const off of offs) off();
    jet.setEmit(0);
  };
}
