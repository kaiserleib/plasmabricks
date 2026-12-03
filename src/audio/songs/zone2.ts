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
  REST_BAR,
  twice,
  uplift,
} from './kit';

// Zone 2, "Undertow": deep, watery C minor house at 122 bpm, shuffled.
//
// Harmony: i9 - VImaj9 - iv9 - v7, two bars each, all rootless voicings that
// share two or three notes with the next chord, so the changes blur:
//   Cm9 (Eb G Bb D over C) | Abmaj9 (C Eb G Bb over Ab) | Fm9 (Ab C Eb G over F) | Gm7 (Bb D F G over G)
// One dub chord per bar feeds a long dotted-eighth echo; the pad's filter
// breathes on a 4-bar LFO; the bass is a soft triangle that sits between kicks.
//
// Form, 8 bars each (15.7 s): I intro (pad, droplets) | A groove | B + clap and
// dub chords | C + lead | D breakdown | E drop. The loop is A..E: 40 bars = 78.7 s.
const CYCLE = [
  { c: 'Cm9', r: 'C2', o: 'C3', hi: 'G5', top: 'D6' },
  { c: 'Abmaj9', r: 'Ab2', o: 'Ab3', hi: 'G5', top: 'C6' },
  { c: 'Fm9', r: 'F2', o: 'F3', hi: 'Ab5', top: 'C6' },
  { c: 'Gm7', r: 'G2', o: 'G3', hi: 'F5', top: 'Bb5' },
];

const BASS = per(CYCLE, (c) =>
  bars(
    fill('. . . R - . R - . . R . . . O -', { R: c.r, O: c.o }),
    fill('. . . R - . R - . . R . . O R .', { R: c.r, O: c.o }),
  ),
);
// The dub chord: once per bar, off the grid's strong steps, left to echo.
const DUB = per(CYCLE, (c) => twice(fill('. . . . . . C . . . . . . . . .', { C: c.c })));
const DUB_BUSY = per(CYCLE, (c) =>
  bars(
    fill('. . . . . . C . . . . . . C . .', { C: c.c }),
    fill('. . . C . . C . . . . . . . . .', { C: c.c }),
  ),
);
const PAD = per(CYCLE, (c) => hold(c.c, 2));
// Droplets: two high notes per two bars, falling into the echo.
const DROPS = per(CYCLE, (c) =>
  bars(
    fill('. . . . . . . . . . a . . . . .', { a: c.hi }),
    fill('. . . b . . . . . . . . . . . .', { b: c.top }),
  ),
);
const LEAD = bars(
  'Eb5 - - - - - D5 - - - - - Bb4 - - -',
  '- - - - - - . . . . . . . . . .',
  'Eb5 - - - - - D5 - - - - - C5 - - -',
  '- - - - - - . . . . . . . . . .',
  'Ab5 - - - - - G5 - - - - - Eb5 - - -',
  '- - - - - - . . . . . . . . . .',
  'F5 - - - - - D5 - - - - - Bb4 - - -',
  '- - - - - - - - - - . . . . . .',
);
const LEAD_DROP = bars(
  'G5 - - - - - Eb5 - - - - - D5 - - -',
  '- - - - - - . . . . . . Bb4 - C5 -',
  'Eb5 - - - - - D5 - - - - - C5 - - -',
  '- - - - - - . . . . . . . . . .',
  'C6 - - - - - Ab5 - - - - - G5 - - -',
  '- - - - - - . . . . . . Eb5 - F5 -',
  'G5 - - - - - F5 - - - - - D5 - - -',
  '- - - - - - - - - - . . . . . .',
);
// A soft rim on the "a" of 2, like a drip.
const RIM = '. . . . . . . r . . . . . . . .';

export const zone2: SongDef = {
  id: 'zone2',
  bpm: 122,
  stepsPerBeat: 4,
  swing: 0.14,
  delay: { steps: 3, feedback: 0.5, tone: 1800 },
  chords: {
    Cm9: 'Eb4 G4 Bb4 D5',
    Abmaj9: 'C4 Eb4 G4 Bb4',
    Fm9: 'Ab3 C4 Eb4 G4',
    Gm7: 'Bb3 D4 F4 G4',
  },
  p1: {
    vol: 0.13,
    wave: 'sine',
    attack: 0.03,
    decay: 0.4,
    sustain: 0.7,
    release: 0.3,
    vibrato: 7,
    vibratoDelay: 0.4,
    send: 0.5,
  },
  p2: {
    vol: 0.22,
    wave: 'sine',
    attack: 0.002,
    decay: 0.11,
    sustain: 0,
    release: 0.02,
    send: 0.8,
  },
  tri: {
    vol: 0.39,
    wave: 'triangle',
    cutoff: 500,
    q: 0.8,
    attack: 0.006,
    decay: 0.2,
    sustain: 0.7,
    release: 0.05,
    duck: 0.55,
  },
  stab: {
    vol: 0.15,
    wave: 'saw',
    cutoff: 600,
    q: 2.2,
    envAmt: 1.6,
    envDecay: 0.22,
    lfoBars: 16,
    lfoDepth: 0.7,
    attack: 0.004,
    decay: 0.2,
    sustain: 0,
    release: 0.04,
    send: 0.7,
    duck: 0.2,
  },
  pad: {
    chordNotes: 3,
    vol: 0.08,
    wave: 'saw',
    cutoff: 480,
    q: 2.5,
    lfoBars: 4,
    lfoDepth: 0.9,
    attack: 0.6,
    decay: 0.8,
    sustain: 0.8,
    release: 0.6,
    duck: 0.65,
  },
  drums: 0.55,
  patterns: {
    I: {
      pad: PAD,
      p2: DROPS,
      kick: drumBars(DUCK, 8),
      hat: drumBars(HAT_TICK, 8),
      noise: uplift(8),
      sweep: { pad: [-1, 0] },
    },
    A: {
      tri: BASS,
      pad: PAD,
      p2: DROPS,
      kick: drumBars(KICK, 8),
      hat: drumBars(HAT_OFF, 8),
      noise: drumBars(RIM, 8),
    },
    B: {
      tri: BASS,
      pad: PAD,
      stab: DUB,
      p2: DROPS,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      noise: drumBars(RIM, 8),
    },
    C: {
      tri: BASS,
      pad: PAD,
      stab: DUB_BUSY,
      p1: LEAD,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      noise: drumBars(RIM, 8),
    },
    D: {
      pad: PAD,
      stab: DUB,
      p1: LEAD,
      p2: DROPS,
      kick: drumBars(DUCK, 8),
      hat: bars(drumBars(REST_BAR, 4), drumBars(HAT_TICK, 4)),
      noise: uplift(8),
      sweep: { pad: [-0.8, 0.8], stab: [-1, 0.6] },
    },
    E: {
      tri: BASS,
      pad: PAD,
      stab: DUB_BUSY,
      p1: LEAD_DROP,
      p2: DROPS,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      noise: crash(8),
    },
  },
  order: ['I', 'A', 'B', 'C', 'D', 'E'],
  loop: 1,
};
