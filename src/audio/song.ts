import {
  DRUMS,
  FLAG_SLIDE,
  noteLengths,
  parseChords,
  parseDrums,
  parseNoteFlags,
  parseNotes,
  parseOrderEntry,
  REST,
} from './notes';

export type PulseDuty = 0.125 | 0.25 | 0.5;
export type Wave = 'pulse' | 'triangle' | 'saw' | 'square' | 'sine';

export interface Instrument {
  /** Peak gain, 0..1. On chord channels this is the level of each chord note. */
  vol: number;
  attack: number;
  decay: number;
  /** Fraction of `vol` held after the decay. */
  sustain: number;
  release: number;
  /** Pulse channels only. */
  duty?: PulseDuty;
  /** Vibrato depth in cents, faded in after `vibratoDelay` seconds on long notes. */
  vibrato?: number;
  vibratoRate?: number;
  vibratoDelay?: number;
  /** Oscillator shape. Defaults to the channel's chip shape: pulse, or triangle on `tri`. */
  wave?: Wave;
  /** Low-pass cutoff in Hz. Without it the channel has no filter at all. */
  cutoff?: number;
  /** Filter resonance (biquad Q). */
  q?: number;
  /** Octaves the filter opens above `cutoff` at each note-on, falling back over `envDecay` s. */
  envAmt?: number;
  envDecay?: number;
  /** Slow cutoff LFO: one full cycle every `lfoBars` bars, swinging ±`lfoDepth` octaves. */
  lfoBars?: number;
  lfoDepth?: number;
  /** Sidechain depth, 0..1: how far this channel dips on every kick. */
  duck?: number;
  /** Level sent to the song's echo (`SongDef.delay`). */
  send?: number;
  /** Pitch glide time in seconds for notes marked `~`. */
  glide?: number;
  /** Level multiplier for notes marked `!` (default 1.35); also opens the filter further. */
  accent?: number;
  /** Chord channels: play only the lowest this-many notes of each chord, to save oscillators. */
  chordNotes?: number;
}

/** Channels with their own instrument: three mono chip channels plus two chord channels. */
export const VOICES = ['p1', 'p2', 'tri', 'stab', 'pad'] as const;
export type VoiceName = (typeof VOICES)[number];
/** Most notes a chord may hold; each is one oscillator. */
export const MAX_CHORD = 4;

/** One pattern: a step string per channel. Missing channels are silent. */
export interface PatternDef {
  p1?: string;
  p2?: string;
  tri?: string;
  noise?: string;
  /** Chord channels: tokens are names from `SongDef.chords`. */
  stab?: string;
  pad?: string;
  /** Extra drum lanes so hits can coincide. Any drum token works in any lane. */
  kick?: string;
  clap?: string;
  hat?: string;
  /**
   * Filter sweep across this pattern, per channel: cutoff offset in octaves at
   * the pattern's start and end. Channels without an entry sit at their own cutoff.
   */
  sweep?: Partial<Record<VoiceName, readonly [number, number]>>;
}

export interface DelayDef {
  /** Echo time in steps (3 = a dotted eighth on a sixteenth grid). */
  steps: number;
  feedback: number;
  /** Low-pass in the feedback loop, Hz, so repeats darken. */
  tone?: number;
}

export interface SongDef {
  id: string;
  bpm: number;
  /** Steps per beat; 4 = sixteenth-note grid. */
  stepsPerBeat: number;
  patterns: Record<string, PatternDef>;
  /** Pattern names, optionally transposed in semitones: `'A'`, `'A+5'`. */
  order: string[];
  /** Index in `order` to jump back to after the last entry, or −1 to stop. */
  loop: number;
  p1: Instrument;
  p2: Instrument;
  tri: Instrument;
  /** Drum mix level. */
  drums: number;
  stab?: Instrument;
  pad?: Instrument;
  /** Chord table for the chord channels: name → notes, e.g. `Am9: 'A3 C4 E4 G4'`. */
  chords?: Record<string, string>;
  /** Delays every odd step by this fraction of a step (0 = straight, ~0.12 = a light shuffle). */
  swing?: number;
  delay?: DelayDef;
}

export const CHANNELS = ['p1', 'p2', 'tri'] as const;
export type MelodicChannel = (typeof CHANNELS)[number];
export const CHORD_CHANNELS = ['stab', 'pad'] as const;
export type ChordChannel = (typeof CHORD_CHANNELS)[number];
export const DRUM_LANES = ['noise', 'kick', 'clap', 'hat'] as const;

/** Compiled per-note flag: the next note slides out of this one, so it skips its release. */
export const FLAG_LEGATO = 4;

export interface CompiledTrack {
  /** MIDI note (or chord index on chord channels) starting on each step, or REST. */
  notes: Int16Array;
  /** Length in steps of the note starting there (0 where none starts). */
  lengths: Uint16Array;
  /** FLAG_ACCENT | FLAG_SLIDE | FLAG_LEGATO for the note starting there. */
  flags: Uint8Array;
}

export interface CompiledPattern {
  steps: number;
  p1: CompiledTrack | null;
  p2: CompiledTrack | null;
  tri: CompiledTrack | null;
  stab: CompiledTrack | null;
  pad: CompiledTrack | null;
  noise: Int8Array | null;
  /** Every drum lane that has hits, `noise` included. */
  lanes: Int8Array[];
  sweep: PatternDef['sweep'] | null;
}

export interface CompiledEntry {
  /** Pattern name as written in the order, without the transpose suffix. */
  name: string;
  pattern: CompiledPattern;
  transpose: number;
}

export interface CompiledSong {
  def: SongDef;
  stepDur: number;
  /** Seconds each odd step is delayed by. */
  swing: number;
  entries: CompiledEntry[];
  loop: number;
  /** Seconds from the loop point to the end, i.e. one loop's length. */
  loopSeconds: number;
  totalSteps: number;
  /** MIDI notes of each chord in `def.chords`, in table order. */
  chords: Int16Array[];
  /** Channels that play at least one note anywhere in the song. */
  uses: Record<VoiceName, boolean>;
  /** True if any lane uses the house kit, whose voices are persistent. */
  kit: boolean;
}

export function stepDuration(bpm: number, stepsPerBeat: number): number {
  return 60 / bpm / stepsPerBeat;
}

function compileSteps(steps: number[], flagsIn: number[] | null): CompiledTrack {
  const lens = noteLengths(steps);
  const notes = new Int16Array(steps.length);
  const flags = new Uint8Array(steps.length);
  let prev = -1;
  for (let i = 0; i < steps.length; i++) {
    const on = lens[i]! > 0;
    notes[i] = on ? steps[i]! : REST;
    if (!on) continue;
    let f = flagsIn?.[i] ?? 0;
    // A slide needs a note sounding right up to this step to slide from.
    if (f & FLAG_SLIDE) {
      if (prev >= 0 && prev + lens[prev]! === i) flags[prev]! |= FLAG_LEGATO;
      else f &= ~FLAG_SLIDE;
    }
    flags[i] = f;
    prev = i;
  }
  return { notes, lengths: Uint16Array.from(lens), flags };
}

function compileTrack(src: string): CompiledTrack {
  return compileSteps(parseNotes(src), parseNoteFlags(src));
}

/** Parses all step strings up front and checks every channel of a pattern has the same length. */
export function compileSong(def: SongDef): CompiledSong {
  const chordNames = Object.keys(def.chords ?? {});
  const chords = chordNames.map((n) => {
    const notes = parseNotes(def.chords![n]!);
    if (notes.length === 0 || notes.length > MAX_CHORD || notes.some((m) => m < 0)) {
      throw new Error(`${def.id}: chord "${n}" needs 1..${MAX_CHORD} notes`);
    }
    return Int16Array.from(notes);
  });
  const uses: Record<VoiceName, boolean> = {
    p1: false,
    p2: false,
    tri: false,
    stab: false,
    pad: false,
  };
  let kit = false;
  const patterns = new Map<string, CompiledPattern>();
  for (const [name, p] of Object.entries(def.patterns)) {
    const where = `${def.id}/${name}`;
    const chordTrack = (ch: ChordChannel): CompiledTrack | null => {
      const src = p[ch];
      if (!src) return null;
      if (!def[ch]) throw new Error(`${where}: "${ch}" has notes but the song has no instrument`);
      try {
        return compileSteps(parseChords(src, chordNames), null);
      } catch (e) {
        throw new Error(`${where}: ${(e as Error).message}`, { cause: e });
      }
    };
    const lanes: Int8Array[] = [];
    for (const lane of DRUM_LANES) {
      const src = p[lane];
      if (src) lanes.push(Int8Array.from(parseDrums(src)));
    }
    const c: CompiledPattern = {
      steps: 0,
      p1: p.p1 ? compileTrack(p.p1) : null,
      p2: p.p2 ? compileTrack(p.p2) : null,
      tri: p.tri ? compileTrack(p.tri) : null,
      stab: chordTrack('stab'),
      pad: chordTrack('pad'),
      noise: p.noise ? lanes[0]! : null,
      lanes,
      sweep: p.sweep ?? null,
    };
    const lens = [...VOICES.map((v) => c[v]?.notes.length), ...lanes.map((l) => l.length)];
    const defined = lens.filter((n): n is number => n !== undefined);
    if (defined.length === 0) throw new Error(`${where}: empty pattern`);
    if (defined.some((n) => n !== defined[0])) {
      throw new Error(`${where}: channel lengths differ (${lens.join(', ')})`);
    }
    c.steps = defined[0]!;
    for (const v of VOICES) if (c[v]?.lengths.some((n) => n > 0)) uses[v] = true;
    if (lanes.some((l) => l.some((d) => d >= DRUMS.K))) kit = true;
    patterns.set(name, c);
  }
  const entries = def.order.map((e) => {
    const { pattern, transpose } = parseOrderEntry(e);
    const p = patterns.get(pattern);
    if (!p) throw new Error(`${def.id}: unknown pattern "${pattern}" in order`);
    return { name: pattern, pattern: p, transpose };
  });
  if (def.loop >= entries.length) throw new Error(`${def.id}: loop index out of range`);
  const stepDur = stepDuration(def.bpm, def.stepsPerBeat);
  let totalSteps = 0;
  let loopSteps = 0;
  entries.forEach((e, i) => {
    totalSteps += e.pattern.steps;
    if (def.loop >= 0 && i >= def.loop) loopSteps += e.pattern.steps;
  });
  return {
    def,
    stepDur,
    swing: (def.swing ?? 0) * stepDur,
    entries,
    loop: def.loop,
    loopSeconds: loopSteps * stepDur,
    totalSteps,
    chords,
    uses,
    kit,
  };
}

/** Position in a song. `done` once a non-looping song runs off its end. */
export interface SongCursor {
  entry: number;
  step: number;
  done: boolean;
}

/** Moves the cursor one step forward in place, following the loop point. */
export function advanceCursor(song: CompiledSong, c: SongCursor): void {
  if (c.done) return;
  c.step++;
  if (c.step < song.entries[c.entry]!.pattern.steps) return;
  c.step = 0;
  c.entry++;
  if (c.entry < song.entries.length) return;
  if (song.loop < 0) {
    c.done = true;
    c.entry = song.entries.length - 1;
  } else {
    c.entry = song.loop;
  }
}

/**
 * Lookahead scheduling: calls `schedule(time)` for every step whose start
 * falls before `horizon`, and returns the next unscheduled step's time. Step
 * times come from the audio clock, so a late timer never drifts the tempo.
 */
export function scheduleWindow(
  nextTime: number,
  stepDur: number,
  horizon: number,
  schedule: (time: number) => boolean,
): number {
  let t = nextTime;
  while (t < horizon) {
    if (!schedule(t)) break;
    t += stepDur;
  }
  return t;
}
