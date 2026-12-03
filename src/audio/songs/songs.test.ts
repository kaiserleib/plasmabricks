import { describe, expect, it } from 'vitest';
import { getVolume, perceptualGain } from '../audio';
import { DRUMS } from '../notes';
import {
  CHORD_CHANNELS,
  compileSong,
  type CompiledPattern,
  type CompiledSong,
  MAX_CHORD,
  VOICES,
} from '../song';
import { SONG_IDS, SONGS } from './index';
import { estimateLoudness } from './loudness';

const ZONES = ['zone1', 'zone2', 'zone3', 'zone4'] as const;
const LOOPS = ['title', ...ZONES, 'core'] as const;
const STINGS = ['clear', 'gameover'] as const;
const BAR = 16;

const compiled = (id: string): CompiledSong => compileSong(SONGS[id]!);

/** The patterns one pass of the loop plays, in order. */
function loopPatterns(s: CompiledSong): CompiledPattern[] {
  return s.entries.slice(Math.max(0, s.loop)).map((e) => e.pattern);
}

/** Calls `f` with a "which drums hit on this step" lookup for every bar of the loop. */
function eachLoopBar(s: CompiledSong, f: (hits: (step: number, drum: number) => boolean) => void) {
  for (const p of loopPatterns(s)) {
    for (let bar = 0; bar < p.steps / BAR; bar++) {
      f((step, drum) => p.lanes.some((lane) => lane[bar * BAR + step] === drum));
    }
  }
}

function loopBars(s: CompiledSong): number {
  return loopPatterns(s).reduce((n, p) => n + p.steps / BAR, 0);
}

describe('song list', () => {
  it('registers exactly the ids the game asks for', () => {
    expect(SONG_IDS).toEqual([
      'title',
      'zone1',
      'zone2',
      'zone3',
      'zone4',
      'core',
      'clear',
      'gameover',
    ]);
    for (const id of SONG_IDS) expect(SONGS[id]!.id).toBe(id);
  });

  it.each(SONG_IDS)('%s compiles on a sixteenth grid in whole bars', (id) => {
    const s = compiled(id);
    expect(s.def.stepsPerBeat).toBe(4);
    for (const e of s.entries) expect(e.pattern.steps % BAR).toBe(0);
  });

  it('has the design tempos: house range, title slowest, core fastest', () => {
    for (const id of ['title', ...ZONES]) {
      expect(SONGS[id]!.bpm).toBeGreaterThanOrEqual(118);
      expect(SONGS[id]!.bpm).toBeLessThanOrEqual(126);
    }
    expect(SONGS.core!.bpm).toBeGreaterThanOrEqual(126);
    expect(SONGS.core!.bpm).toBeLessThanOrEqual(130);
    for (const id of STINGS) {
      expect(SONGS[id]!.bpm).toBeGreaterThanOrEqual(118);
      expect(SONGS[id]!.bpm).toBeLessThanOrEqual(130);
    }
    const bpms = LOOPS.map((id) => SONGS[id]!.bpm);
    expect(Math.min(...bpms)).toBe(SONGS.title!.bpm);
    expect(Math.max(...bpms)).toBe(SONGS.core!.bpm);
    // Zones speed up as the game goes on.
    const zones = ZONES.map((id) => SONGS[id]!.bpm);
    expect(zones).toEqual([...zones].sort((a, b) => a - b));
  });
});

describe('loops', () => {
  it('have the stated lengths', () => {
    const seconds = Object.fromEntries(
      LOOPS.map((id) => [id, +compiled(id).loopSeconds.toFixed(1)]),
    );
    expect(seconds).toEqual({
      title: 81.4,
      zone1: 80,
      zone2: 78.7,
      zone3: 77.4,
      zone4: 76.2,
      core: 67.5,
    });
  });

  it.each(LOOPS)('%s loops for 60 to 90 s, in a multiple of four bars', (id) => {
    const s = compiled(id);
    expect(s.loop).toBeGreaterThanOrEqual(0);
    expect(s.loopSeconds).toBeGreaterThanOrEqual(60);
    expect(s.loopSeconds).toBeLessThanOrEqual(90);
    // Four-bar phrases, so the seam lands on a phrase boundary.
    expect(loopBars(s) % 4).toBe(0);
  });

  it.each(LOOPS)('%s is house: four-on-the-floor, off-beat open hats, clap on 2 and 4', (id) => {
    const s = compiled(id);
    const bars = loopBars(s);
    let four = 0;
    let strayKick = 0;
    let offbeat = 0;
    let clap = 0;
    let sixteenths = 0;
    eachLoopBar(s, (hits) => {
      const kick = (i: number) => hits(i, DRUMS.K);
      if (kick(0) && kick(4) && kick(8) && kick(12)) four++;
      // Besides the four beats, only a pickup on the last off-beat is allowed.
      for (let i = 0; i < BAR; i++) if (kick(i) && i % 4 !== 0 && i !== 14) strayKick++;
      if ([2, 6, 10, 14].every((i) => hits(i, DRUMS.O) || hits(i, DRUMS.H))) offbeat++;
      if (hits(4, DRUMS.p) && hits(12, DRUMS.p)) clap++;
      let closed = 0;
      for (let i = 0; i < BAR; i++) if (hits(i, DRUMS.x)) closed++;
      if (closed >= 8) sixteenths++;
    });
    expect(four / bars).toBeGreaterThanOrEqual(0.75);
    expect(strayKick).toBe(0);
    expect(offbeat / bars).toBeGreaterThanOrEqual(0.6);
    expect(clap / bars).toBeGreaterThanOrEqual(0.4);
    expect(sixteenths / bars).toBeGreaterThanOrEqual(0.4);
  });

  it.each(LOOPS)('%s has a breakdown: kick out, pads in, then the kick returns', (id) => {
    const s = compiled(id);
    const patterns = loopPatterns(s);
    const hasKick = (p: CompiledPattern) => p.lanes.some((l) => l.includes(DRUMS.K));
    const at = patterns.findIndex((p) => !hasKick(p) && p.pad !== null && p.steps >= 4 * BAR);
    expect(at).toBeGreaterThanOrEqual(0);
    // Silent kicks keep the pads pumping while the real one is out.
    expect(patterns[at]!.lanes.some((l) => l.includes(DRUMS.d))).toBe(true);
    const next = patterns[(at + 1) % patterns.length]!;
    expect(hasKick(next)).toBe(true);
  });

  it.each(LOOPS)('%s evolves: sections differ in which layers play', (id) => {
    const s = compiled(id);
    const layers = (p: CompiledPattern) =>
      VOICES.filter((v) => p[v]?.lengths.some((n) => n > 0)).join('+') + `/${p.lanes.length}`;
    const distinct = new Set(loopPatterns(s).map(layers));
    expect(distinct.size).toBeGreaterThanOrEqual(4);
  });

  it.each(LOOPS)('%s keeps the bass out of the kick: off the beat, ducked, above it', (id) => {
    const s = compiled(id);
    expect(s.def.tri.duck).toBeGreaterThanOrEqual(0.4);
    let onKick = 0;
    let notes = 0;
    for (const e of s.entries) {
      const p = e.pattern;
      if (!p.tri) continue;
      for (let i = 0; i < p.steps; i++) {
        if (p.tri.lengths[i] === 0) continue;
        notes++;
        const midi = p.tri.notes[i]! + e.transpose;
        // A1 (55 Hz) clears the kick's 46 Hz body; C4 is the top of bass territory.
        expect(midi).toBeGreaterThanOrEqual(33);
        expect(midi).toBeLessThanOrEqual(60);
        // The pickup kick on the last off-beat may share its step; the four beats may not.
        if (i % 4 === 0 && p.lanes.some((l) => l[i] === DRUMS.K)) onKick++;
      }
    }
    expect(notes).toBeGreaterThan(0);
    expect(onKick).toBe(0);
  });

  it.each(LOOPS)('%s voices its chords as sevenths and ninths in the mid register', (id) => {
    const s = compiled(id);
    expect(s.chords.length).toBeGreaterThanOrEqual(2);
    for (const chord of s.chords) {
      expect(chord.length).toBeGreaterThanOrEqual(3);
      expect(new Set(Array.from(chord, (m) => m % 12)).size).toBeGreaterThanOrEqual(3);
      for (const m of chord) {
        expect(m).toBeGreaterThanOrEqual(53);
        expect(m).toBeLessThanOrEqual(74);
      }
    }
  });

  it.each(LOOPS)('%s keeps leads and arps in range', (id) => {
    const s = compiled(id);
    for (const e of s.entries) {
      for (const ch of ['p1', 'p2'] as const) {
        const track = e.pattern[ch];
        if (!track) continue;
        for (let i = 0; i < e.pattern.steps; i++) {
          if (track.lengths[i] === 0) continue;
          const midi = track.notes[i]! + e.transpose;
          // The acid line in zone3 is the one low part on these channels.
          expect(midi).toBeGreaterThanOrEqual(id === 'zone3' && ch === 'p2' ? 43 : 60);
          expect(midi).toBeLessThanOrEqual(90);
        }
      }
    }
  });
});

describe('stings', () => {
  it.each(STINGS)('%s plays once and is short', (id) => {
    const s = compiled(id);
    expect(s.loop).toBe(-1);
    expect(s.loopSeconds).toBe(0);
    expect(s.entries.length).toBe(1);
    const seconds = s.totalSteps * s.stepDur;
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(7);
  });

  it('have the stated lengths', () => {
    const len = (id: string) => +(compiled(id).totalSteps * compiled(id).stepDur).toFixed(1);
    expect(len('clear')).toBe(3.9);
    expect(len('gameover')).toBe(6.1);
  });
});

describe('voice budget', () => {
  it.each(SONG_IDS)('%s runs at most 12 persistent voices', (id) => {
    const s = compiled(id);
    let chordSize = 1;
    for (const c of s.chords) chordSize = Math.max(chordSize, c.length);
    expect(chordSize).toBeLessThanOrEqual(MAX_CHORD);
    let voices = 0;
    for (const v of VOICES) {
      if (!s.uses[v]) continue;
      const chord = (CHORD_CHANNELS as readonly string[]).includes(v);
      voices += chord ? Math.min(chordSize, s.def[v]!.chordNotes ?? chordSize) : 1;
    }
    // The house kit is one kick oscillator and one shared noise source.
    if (s.kit) voices += 2;
    expect(voices).toBeLessThanOrEqual(12);
  });
});

describe('loudness', () => {
  const est = Object.fromEntries(SONG_IDS.map((id) => [id, estimateLoudness(SONGS[id]!)]));
  const db = (x: number) => 20 * Math.log10(x);

  it('is consistent across the looping songs (within 3 dB of each other)', () => {
    const levels = LOOPS.map((id) => db(est[id]!.rms));
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(3);
  });

  it('keeps the stings no louder than the loudest loop', () => {
    const top = Math.max(...LOOPS.map((id) => est[id]!.rms));
    for (const id of STINGS) expect(est[id]!.rms).toBeLessThanOrEqual(top * 1.1);
  });

  it('sits below the sfx bus at the default mix', () => {
    // SFX presets peak around 0.2 to 0.5 on a bus at unity; music must stay well under that.
    const bus = perceptualGain(getVolume('music'));
    expect(bus).toBeLessThan(perceptualGain(getVolume('sfx')));
    for (const id of SONG_IDS) {
      expect(est[id]!.rms * bus).toBeLessThan(0.05);
      // `peak` is the worst case, every onset on a step summed in phase; renders peak near half of it.
      expect(est[id]!.peak * bus).toBeLessThan(0.35);
    }
  });

  it('ranks a denser mix louder', () => {
    const def = SONGS.zone1!;
    const loud = { ...def, drums: 1, tri: { ...def.tri, vol: 0.8 } };
    expect(estimateLoudness(loud).rms).toBeGreaterThan(est.zone1!.rms);
  });
});
