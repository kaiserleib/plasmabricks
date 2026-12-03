import { DRUMS, midiToFreq } from '../notes';
import {
  compileSong,
  type Instrument,
  type SongDef,
  type VoiceName,
  VOICES,
  type Wave,
} from '../song';

/**
 * A rough loudness estimate computed straight from a song's notes, with no
 * audio context, so tests can hold the songs to a common level. It mirrors
 * music.ts closely enough to rank songs (tools/music.html renders the real
 * thing offline to compare): each sounding step contributes its envelope level
 * times the RMS of its waveform's harmonics below the filter cutoff, and each
 * drum hit an energy and a peak taken from music.ts's drum recipes. Ducking,
 * the echo and filter LFOs are ignored.
 */
export interface LoudnessEstimate {
  /** Root-mean-square level over one loop (or the whole song if it doesn't loop). */
  rms: number;
  /** Highest summed onset level on any step. */
  peak: number;
}

/** Amplitude of harmonic `n` of a peak-normalized wave. */
function harmonic(wave: Wave, n: number, duty: number): number {
  switch (wave) {
    case 'sine':
      return n === 1 ? 1 : 0;
    case 'saw':
      return 2 / (Math.PI * n);
    case 'square':
      return n % 2 ? 4 / (Math.PI * n) : 0;
    case 'triangle':
      return n % 2 ? 8 / (Math.PI * Math.PI * n * n) : 0;
    case 'pulse':
      // Scaled so the full series matches a peak-normalized, DC-free pulse: rms² = d / (1 − d).
      return (2 * Math.sin(Math.PI * n * duty)) / (Math.PI * n * (1 - duty));
  }
}

/** RMS of one note of `inst` at `hz`, counting only the harmonics its filter passes. */
export function noteRms(inst: Instrument, chip: Wave, hz: number): number {
  const wave = inst.wave ?? chip;
  let top = 20000;
  // The filter envelope holds the cutoff above its resting value for part of each note.
  if (inst.cutoff !== undefined) top = inst.cutoff * Math.pow(2, 0.4 * (inst.envAmt ?? 0));
  const count = Math.max(1, Math.min(64, Math.floor(top / hz)));
  let sum = 0;
  for (let n = 1; n <= count; n++) {
    const a = harmonic(wave, n, inst.duty ?? 0.5);
    sum += (a * a) / 2;
  }
  return Math.sqrt(sum);
}

// Per drum code: [energy in amplitude²·s, peak amplitude]. An exponential fade
// to 0.0005 over `len` has energy ≈ vol²·len / 15; a time-constant decay,
// vol²·tc / 2. Noise voices are scaled by the share of the band their filter passes.
const e = (vol: number, len: number): number => (vol * vol * len) / 15;
const DRUM_LOUDNESS: Record<number, readonly [number, number]> = {
  [DRUMS.k]: [e(1, 0.2) + e(0.25, 0.02), 1.25],
  [DRUMS.s]: [e(0.5, 0.08) + e(0.55, 0.16), 1.05],
  [DRUMS.h]: [e(0.3, 0.035), 0.3],
  [DRUMS.o]: [e(0.28, 0.2), 0.28],
  [DRUMS.c]: [e(0.45, 1.1) + e(0.2, 0.6), 0.65],
  [DRUMS.t]: [e(0.8, 0.18), 0.8],
  [DRUMS.K]: [0.5 * (0.05 + 0.07 / 2), 1],
  [DRUMS.p]: [0.03 * 1.3 * 1.3 * (0.055 / 2 + 0.008), 0.45],
  [DRUMS.x]: [0.2 * 0.26 * 0.26 * 0.004, 0.15],
  [DRUMS.H]: [0.2 * 0.45 * 0.45 * 0.006, 0.25],
  [DRUMS.O]: [0.2 * 0.55 * 0.55 * 0.02, 0.3],
  [DRUMS.r]: [e(0.3, 0.03), 0.3],
  [DRUMS.u]: [0.002, 0.1],
  [DRUMS.d]: [0, 0],
};

const chipWave = (v: VoiceName): Wave => (v === 'tri' ? 'triangle' : 'pulse');

export function estimateLoudness(def: SongDef): LoudnessEstimate {
  const song = compileSong(def);
  const dt = song.stepDur;
  const first = Math.max(0, song.loop);
  let energy = 0;
  let steps = 0;
  let peak = 0;
  // Per channel: steps left of the sounding note, and its RMS at full level.
  const left: Record<VoiceName, number> = { p1: 0, p2: 0, tri: 0, stab: 0, pad: 0 };
  const rms: Record<VoiceName, number> = { p1: 0, p2: 0, tri: 0, stab: 0, pad: 0 };
  for (let ei = first; ei < song.entries.length; ei++) {
    const entry = song.entries[ei]!;
    const p = entry.pattern;
    for (const v of VOICES) left[v] = 0;
    for (let i = 0; i < p.steps; i++) {
      let onset = 0;
      for (const v of VOICES) {
        const inst = def[v];
        const track = p[v];
        if (!inst) continue;
        let level = 0;
        if (track && track.lengths[i]! > 0) {
          left[v] = track.lengths[i]!;
          const note = track.notes[i]!;
          if (v === 'stab' || v === 'pad') {
            // Chord notes are unrelated in phase, so their powers add.
            let sq = 0;
            const chord = song.chords[note]!;
            const count = Math.min(chord.length, inst.chordNotes ?? chord.length);
            for (let n = 0; n < count; n++) {
              const r = noteRms(inst, chipWave(v), midiToFreq(chord[n]! + entry.transpose));
              sq += r * r;
            }
            rms[v] = Math.sqrt(sq);
            onset += inst.vol * count;
          } else {
            rms[v] = noteRms(inst, chipWave(v), midiToFreq(note + entry.transpose));
            onset += inst.vol;
          }
          level = (inst.vol + inst.vol * inst.sustain) / 2;
        } else if (left[v] > 0) {
          level = inst.vol * inst.sustain;
        }
        if (left[v] > 0) left[v]--;
        const a = level * rms[v];
        energy += a * a * dt;
      }
      for (const lane of p.lanes) {
        const hit = lane[i]!;
        const drum = hit >= 0 ? DRUM_LOUDNESS[hit] : undefined;
        if (!drum) continue;
        energy += drum[0] * def.drums * def.drums;
        onset += drum[1] * def.drums;
      }
      if (onset > peak) peak = onset;
      steps++;
    }
  }
  return { rms: Math.sqrt(energy / Math.max(dt, steps * dt)), peak };
}
