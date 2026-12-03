import type { SongDef } from '../song';
import {
  bars,
  CLAP,
  CLAP_FILL,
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
  twice,
  uplift,
} from './kit';

// Zone 1, "Sunset Drive": warm D major house at 120 bpm with a light shuffle.
//
// Harmony: IVmaj9 - iii7 - vi9 - V6/9, two bars each, so the loop never lands
// on the tonic and keeps rolling:
//   Gmaj9 (B D F# A over G) | F#m7 (A C# E over F#) | Bm9 (D F# A C# over B) | A6/9 (C# E F# B over A)
// The upper voices move by step between chords. The bass plays the off-beats
// (never the kick's step) and ducks under the kick.
//
// Form, 8 bars each (16 s): I intro (pads, no kick) | A groove | B + clap and
// stabs | C + lead hook | D breakdown (kick out, pads swell, uplift) | E drop.
// The loop is A..E: 40 bars = 80 s.
const CYCLE = [
  { c: 'Gmaj9', r: 'G2', o: 'G3', a: 'B4', b: 'D5', e: 'F#5', f: 'A5' },
  { c: 'F#m7', r: 'F#2', o: 'F#3', a: 'A4', b: 'C#5', e: 'E5', f: 'A5' },
  { c: 'Bm9', r: 'B1', o: 'B2', a: 'D5', b: 'F#5', e: 'A5', f: 'C#6' },
  { c: 'A69', r: 'A1', o: 'A2', a: 'C#5', b: 'E5', e: 'F#5', f: 'B5' },
];

const BASS = per(CYCLE, (c) => twice(fill('. . R - . . R - . . R - . O R -', { R: c.r, O: c.o })));
const STAB = per(CYCLE, (c) => twice(fill('C . . C . . C . . . C . . C . .', { C: c.c })));
const STAB_SPARSE = per(CYCLE, (c) =>
  bars(
    fill('. . . C . . . . . . C . . . . .', { C: c.c }),
    fill('. . . C . . . . . . . . . . . .', { C: c.c }),
  ),
);
const PAD = per(CYCLE, (c) => hold(c.c, 2));
const ARP = per(CYCLE, (c) =>
  twice(fill('a . b . e . f . e . b . a . b .', { a: c.a, b: c.b, e: c.e, f: c.f })),
);
// The hook answers in the second half of each bar pair and leaves room around it.
const LEAD = bars(
  '. . . . . . . . F#5 - - - A5 - - -',
  'B5 - - - - - A5 - - - - - . . . .',
  '. . . . . . . . E5 - - - F#5 - - -',
  'A5 - - - - - E5 - - - - - . . . .',
  '. . . . . . . . F#5 - - - A5 - - -',
  'C#6 - - - - - B5 - - - - - . . . .',
  '. . . . . . . . B5 - - - A5 - - -',
  'F#5 - - - - - E5 - - - - - - - . .',
);
// The drop lifts the same hook's peaks.
const LEAD_HIGH = bars(
  '. . . . . . . . F#5 - - - A5 - - -',
  'D6 - - - - - B5 - - - - - . . . .',
  '. . . . . . . . E5 - - - A5 - - -',
  'C#6 - - - - - A5 - - - - - . . . .',
  '. . . . . . . . F#5 - - - A5 - - -',
  'E6 - - - - - C#6 - - - - - . . . .',
  '. . . . . . . . B5 - - - C#6 - - -',
  'B5 - - - - - F#5 - - - - - - - . .',
);

export const zone1: SongDef = {
  id: 'zone1',
  bpm: 120,
  stepsPerBeat: 4,
  swing: 0.1,
  delay: { steps: 3, feedback: 0.36, tone: 2600 },
  chords: {
    Gmaj9: 'B3 D4 F#4 A4',
    'F#m7': 'A3 C#4 E4 A4',
    Bm9: 'D4 F#4 A4 C#5',
    A69: 'C#4 E4 F#4 B4',
  },
  p1: {
    vol: 0.16,
    wave: 'triangle',
    attack: 0.012,
    decay: 0.25,
    sustain: 0.6,
    release: 0.18,
    vibrato: 9,
    vibratoDelay: 0.3,
    send: 0.4,
  },
  p2: {
    vol: 0.12,
    wave: 'square',
    cutoff: 1500,
    q: 1,
    envAmt: 1.6,
    envDecay: 0.09,
    attack: 0.002,
    decay: 0.1,
    sustain: 0,
    release: 0.02,
    send: 0.5,
  },
  tri: {
    vol: 0.45,
    wave: 'saw',
    cutoff: 320,
    q: 2,
    envAmt: 1.8,
    envDecay: 0.14,
    attack: 0.004,
    decay: 0.14,
    sustain: 0.6,
    release: 0.04,
    duck: 0.5,
  },
  stab: {
    vol: 0.11,
    wave: 'saw',
    cutoff: 800,
    q: 1.6,
    envAmt: 2,
    envDecay: 0.16,
    lfoBars: 16,
    lfoDepth: 0.5,
    attack: 0.003,
    decay: 0.15,
    sustain: 0,
    release: 0.03,
    send: 0.35,
    duck: 0.2,
  },
  pad: {
    chordNotes: 3,
    vol: 0.08,
    wave: 'saw',
    cutoff: 650,
    q: 0.8,
    lfoBars: 8,
    lfoDepth: 0.6,
    attack: 0.5,
    decay: 0.6,
    sustain: 0.8,
    release: 0.5,
    duck: 0.6,
  },
  drums: 0.55,
  patterns: {
    I: {
      pad: PAD,
      p2: ARP,
      kick: drumBars(DUCK, 8),
      hat: drumBars(HAT_TICK, 8),
      noise: uplift(8),
      sweep: { pad: [-1.2, 0], p2: [-1, 0] },
    },
    A: {
      tri: BASS,
      pad: PAD,
      p2: ARP,
      kick: drumBars(KICK, 8, KICK_PUSH),
      hat: drumBars(HAT_OFF, 8),
    },
    B: {
      tri: BASS,
      pad: PAD,
      stab: STAB,
      kick: drumBars(KICK, 8),
      clap: drumBars(CLAP, 8, CLAP_FILL),
      hat: drumBars(HAT_16, 8),
    },
    C: {
      tri: BASS,
      pad: PAD,
      stab: STAB,
      p1: LEAD,
      p2: ARP,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
    },
    D: {
      pad: PAD,
      stab: STAB_SPARSE,
      p1: LEAD,
      p2: ARP,
      kick: drumBars(DUCK, 8),
      hat: drumBars(HAT_TICK, 8),
      noise: uplift(8),
      sweep: { pad: [-1, 0.6], p2: [-1.5, 0.3], stab: [-1, 0.5] },
    },
    E: {
      tri: BASS,
      pad: PAD,
      stab: STAB,
      p1: LEAD_HIGH,
      p2: ARP,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8, CLAP_FILL),
      hat: drumBars(HAT_16, 8),
      noise: crash(8),
    },
  },
  order: ['I', 'A', 'B', 'C', 'D', 'E'],
  loop: 1,
};
