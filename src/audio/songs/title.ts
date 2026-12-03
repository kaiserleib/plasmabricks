import type { SongDef } from '../song';
import {
  bars,
  CLAP,
  crash,
  drumBars,
  DUCK,
  fill,
  HAT_16,
  HAT_OFF,
  HAT_TICK,
  hold,
  KICK,
  KICK_PUSH,
  per,
  rests,
  twice,
  uplift,
} from './kit';

// Title, "Afterglow": dreamy, slow-building house at 118 bpm, the slowest track.
//
// Harmony floats between C major and A minor without settling on either:
// IVmaj9 - V6/9 - vi9 - iii7, two bars each, in close rootless voicings that
// keep E on top or inside every chord as a pedal:
//   Fmaj9 (A C E G over F) | G6/9 (B D E A over G) | Am9 (C E G B over A) | Em7 (B D E G over E)
// A dotted pluck arpeggio runs into a dotted-eighth echo; the bell lead enters late.
//
// Form, 8 bars each (16.3 s), and every section adds one thing: I pads and
// arpeggio, filter opening | A + kick, bass, off-beat hats | B + clap, stabs,
// sixteenth hats | C + lead | E full, lead again. The whole thing loops, so the
// kickless I doubles as the breakdown: 40 bars = 81.4 s.
const CYCLE = [
  { c: 'Fmaj9', R: 'F2', O: 'F3', a: 'A4', b: 'C5', e: 'E5', f: 'G5' },
  { c: 'G69', R: 'G2', O: 'G3', a: 'B4', b: 'D5', e: 'E5', f: 'A5' },
  { c: 'Am9', R: 'A2', O: 'A3', a: 'C5', b: 'E5', e: 'G5', f: 'B5' },
  { c: 'Em7', R: 'E2', O: 'E3', a: 'B4', b: 'D5', e: 'E5', f: 'G5' },
];

const BASS = per(CYCLE, (c) =>
  bars(fill('. . R - - - . . . . R - . . R -', c), fill('. . R - - - . . . . R - . O . .', c)),
);
const ARP = per(CYCLE, (c) => twice(fill('a . . b . . e . f . . e . . b .', c)));
const STAB = per(CYCLE, (c) => twice(fill('. . . C . . . . . . C . . . . .', { C: c.c })));
const PAD = per(CYCLE, (c) => hold(c.c, 2));
const LEAD = bars(
  'E5 - - - - - - - - - - - G5 - - -',
  'A5 - - - - - - - - - - - . . . .',
  'D5 - - - - - - - - - - - E5 - - -',
  'B5 - - - - - - - A5 - - - - - . .',
  'C6 - - - - - - - - - - - B5 - - -',
  'G5 - - - - - - - - - - - . . . .',
  'E5 - - - - - - - - - - - G5 - - -',
  'D5 - - - - - - - - - - - - - . .',
);

export const title: SongDef = {
  id: 'title',
  bpm: 118,
  stepsPerBeat: 4,
  swing: 0.08,
  delay: { steps: 3, feedback: 0.45, tone: 2400 },
  chords: {
    Fmaj9: 'A3 C4 E4 G4',
    G69: 'B3 D4 E4 A4',
    Am9: 'C4 E4 G4 B4',
    Em7: 'B3 D4 E4 G4',
  },
  p1: {
    vol: 0.14,
    wave: 'triangle',
    attack: 0.02,
    decay: 0.5,
    sustain: 0.55,
    release: 0.3,
    vibrato: 8,
    vibratoDelay: 0.4,
    send: 0.5,
  },
  p2: {
    vol: 0.18,
    wave: 'triangle',
    attack: 0.002,
    decay: 0.14,
    sustain: 0,
    release: 0.03,
    send: 0.6,
  },
  tri: {
    vol: 0.34,
    wave: 'triangle',
    cutoff: 600,
    q: 0.8,
    attack: 0.008,
    decay: 0.25,
    sustain: 0.7,
    release: 0.06,
    duck: 0.5,
  },
  stab: {
    vol: 0.13,
    wave: 'saw',
    cutoff: 700,
    q: 1.4,
    envAmt: 1.8,
    envDecay: 0.2,
    attack: 0.004,
    decay: 0.18,
    sustain: 0,
    release: 0.04,
    send: 0.5,
    duck: 0.2,
  },
  pad: {
    chordNotes: 3,
    vol: 0.09,
    wave: 'saw',
    cutoff: 600,
    q: 1,
    lfoBars: 8,
    lfoDepth: 0.7,
    attack: 0.8,
    decay: 0.8,
    sustain: 0.8,
    release: 0.6,
    duck: 0.55,
  },
  drums: 0.5,
  patterns: {
    I: {
      pad: PAD,
      p2: ARP,
      kick: drumBars(DUCK, 8),
      hat: bars(rests(4), drumBars(HAT_TICK, 4)),
      noise: uplift(8),
      sweep: { pad: [-1.2, 0.3] },
    },
    A: {
      tri: BASS,
      pad: PAD,
      p2: ARP,
      kick: drumBars(KICK, 8),
      hat: drumBars(HAT_OFF, 8),
    },
    B: {
      tri: BASS,
      pad: PAD,
      p2: ARP,
      stab: STAB,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
    },
    C: {
      tri: BASS,
      pad: PAD,
      p2: ARP,
      stab: STAB,
      p1: LEAD,
      kick: drumBars(KICK, 8),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
    },
    E: {
      tri: BASS,
      pad: PAD,
      p2: ARP,
      stab: STAB,
      p1: LEAD,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      noise: crash(8),
      sweep: { pad: [0.3, 0.8], stab: [0, 0.8] },
    },
  },
  order: ['I', 'A', 'B', 'C', 'E'],
  loop: 0,
};
