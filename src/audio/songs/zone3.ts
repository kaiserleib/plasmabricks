import { rep } from '../notes';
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
  rests,
  uplift,
} from './kit';

// Zone 3, "Voltage": acid-tinged A minor house at 124 bpm, straight sixteenths.
//
// The song is one 303-style line (resonant saw, slides `~`, accents `!`) that
// never changes key; what moves is its filter, swept over whole sections, and
// the bass under it: A for four bars, then F and G for two each, which recolors
// the same line as Am, Fmaj7 and G6/9. The Bb in bar 2 is the acid tang (b2).
// Stabs: Am9 (G B C E), Fmaj7 (F A C E), G6 (G B D E), one common tone at least.
//
// Form, 8 bars each (15.5 s): I intro (kick, hats, line closed) | A + bass and
// clap, opening | B + stabs, wide open | C breakdown (kick out, pad, line
// rising from closed) | D drop | E groove, closing again. The loop is A..E:
// 40 bars = 77.4 s, and its filter ends where A begins.
const ACID_A = 'A2 A2 A3! A2 C3~ A2 . A2 G2 A2! A3 - E3~ G3 A2 .';
const ACID_B = 'A2 A2 A3! A2 C3~ A2 . A2 G2 A2! A3 - Bb2~ A2 G2! .';
const ACID_C = 'A2 A2 A3! A2 D3~ C3 . A2 E3! D3~ C3 . A2 G2 A2! .';
const ACID = bars(ACID_A, ACID_B, ACID_A, ACID_C, ACID_A, ACID_B, ACID_A, ACID_C);
// Breakdown: the line thins to its accents.
const ACID_THIN = rep(bars('A2 . A3! - C3~ A2 . . G2 . A3! . . . A2 .', ACID_B), 4);

const ROOTS = ['A1', 'A1', 'A1', 'A1', 'F2', 'F2', 'G2', 'G2'];
// Off-beat sub with a pickup; ducked, and never on the kick's own step.
const BASS = ROOTS.map((r) => fill('. . R - . . R - . . R - . . R R', { R: r })).join(' | ');
const CHORDS = ['Am9', 'Am9', 'Am9', 'Am9', 'Fmaj7', 'Fmaj7', 'G6', 'G6'];
const STAB = CHORDS.map((c) => fill('. . . C . . . . . . C . . . . .', { C: c })).join(' | ');
const STAB_DROP = CHORDS.map((c) => fill('. . . C . . C . . . C . . C . .', { C: c })).join(' | ');
const PAD = bars(hold('Am9', 4), hold('Fmaj7', 2), hold('G6', 2));
// A siren over the drop: long notes, a fifth then the octave.
const LEAD = bars(
  hold('E5', 2),
  hold('A5', 2),
  'C6 - - - - - - - - - - - B5 - - -',
  'A5 - - - - - - - - - - - . . . .',
  hold('B5', 1),
  'G5 - - - - - - - - - - - . . . .',
);
const RIM = '. . . r . . r . . . . r . . r .';

export const zone3: SongDef = {
  id: 'zone3',
  bpm: 124,
  stepsPerBeat: 4,
  delay: { steps: 3, feedback: 0.3, tone: 3200 },
  chords: {
    Am9: 'C4 E4 G3 B3',
    Fmaj7: 'A3 C4 E4 F3',
    G6: 'G3 B3 D4 E4',
  },
  p1: {
    vol: 0.13,
    wave: 'saw',
    cutoff: 1800,
    q: 1,
    attack: 0.05,
    decay: 0.4,
    sustain: 0.75,
    release: 0.25,
    vibrato: 12,
    vibratoDelay: 0.5,
    send: 0.4,
  },
  // The 303.
  p2: {
    vol: 0.16,
    wave: 'saw',
    cutoff: 420,
    q: 9,
    envAmt: 2.4,
    envDecay: 0.11,
    glide: 0.06,
    accent: 1.4,
    attack: 0.003,
    decay: 0.09,
    sustain: 0.55,
    release: 0.02,
    send: 0.22,
    duck: 0.25,
  },
  tri: {
    vol: 0.4,
    wave: 'triangle',
    attack: 0.005,
    decay: 0.15,
    sustain: 0.75,
    release: 0.04,
    duck: 0.6,
  },
  stab: {
    vol: 0.11,
    wave: 'square',
    cutoff: 1100,
    q: 1.2,
    envAmt: 1.5,
    envDecay: 0.12,
    attack: 0.003,
    decay: 0.12,
    sustain: 0,
    release: 0.03,
    send: 0.45,
    duck: 0.2,
  },
  pad: {
    chordNotes: 3,
    vol: 0.07,
    wave: 'saw',
    cutoff: 600,
    q: 1.2,
    lfoBars: 8,
    lfoDepth: 0.5,
    attack: 0.6,
    decay: 0.6,
    sustain: 0.8,
    release: 0.5,
    duck: 0.6,
  },
  drums: 0.55,
  patterns: {
    I: {
      p2: ACID,
      kick: drumBars(KICK, 8, KICK_PUSH),
      hat: bars(drumBars(HAT_TICK, 4), drumBars(HAT_OFF, 4)),
      sweep: { p2: [-1.6, -0.6] },
    },
    A: {
      p2: ACID,
      tri: BASS,
      kick: drumBars(KICK, 8),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      sweep: { p2: [-0.6, 0.5] },
    },
    B: {
      p2: ACID,
      tri: BASS,
      stab: STAB,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8, CLAP_FILL),
      hat: drumBars(HAT_16, 8),
      noise: drumBars(RIM, 8),
      sweep: { p2: [0.5, 1.5] },
    },
    C: {
      p2: ACID_THIN,
      pad: PAD,
      kick: drumBars(DUCK, 8),
      hat: bars(rests(4), drumBars(HAT_TICK, 4)),
      noise: uplift(8),
      sweep: { p2: [-1.6, 0.8], pad: [-1, 0.8] },
    },
    D: {
      p2: ACID,
      tri: BASS,
      stab: STAB_DROP,
      pad: PAD,
      p1: LEAD,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8, CLAP_FILL),
      hat: drumBars(HAT_16, 8),
      noise: crash(8),
      sweep: { p2: [1, 1.6] },
    },
    E: {
      p2: ACID,
      tri: BASS,
      stab: STAB,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      noise: drumBars(RIM, 8),
      sweep: { p2: [1.6, -0.6] },
    },
  },
  order: ['I', 'A', 'B', 'C', 'D', 'E'],
  loop: 1,
};
