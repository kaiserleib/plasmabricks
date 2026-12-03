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
  HAT_TIGHT,
  hold,
  KICK,
  KICK_PUSH,
  per,
  rests,
  twice,
  uplift,
} from './kit';

// Core fight, "Meltdown": tense E minor at 128 bpm, the fastest track.
//
// Harmony: i9 - bIImaj7#11 - i9 - V7b9, two bars each. The F chord a semitone
// above the tonic and the B7b9 (rootless: A C D# F#, a diminished seventh) are
// the two classic sources of dread; the lead ends each cycle on C falling to B,
// the b9 resolving to the dominant's root, and the loop snaps back to E minor.
//   Em9 (G B D F# over E) | Fmaj7#11 (A B C E over F) | Em9 | B7b9 (A C D# F# over B)
// The bass drives every sixteenth except the kick's own, and ducks under it.
//
// Form: I intro, 4 bars (kick and arp rising) | A groove, 8 | B + stabs and
// lead, 8 | C breakdown, 4 (short: a boss fight shouldn't lose its pulse for
// long; snare roll and uplift) | D drop, 8 | E groove with stabs, 8.
// The loop is A..E: 36 bars = 67.5 s.
type Chord = Record<'c' | 'R' | 'O' | 'a' | 'b' | 'e' | 'f', string>;
const EM: Chord = { c: 'Em9', R: 'E2', O: 'E3', a: 'E5', b: 'B4', e: 'D5', f: 'F#5' };
const F: Chord = { c: 'Fmaj7', R: 'F2', O: 'F3', a: 'E5', b: 'C5', e: 'F5', f: 'B5' };
const B7: Chord = { c: 'B7b9', R: 'B1', O: 'B2', a: 'D#5', b: 'B4', e: 'C5', f: 'F#5' };
const CYCLE = [EM, F, EM, B7];

const bass = (c: Chord): string => twice(fill('. R R R . R O R . R R R . R O R', c));
// 3+3+2: the arp pulls against the four-on-the-floor.
const arp = (c: Chord): string => twice(fill('a . b a . b e . a . b a . b f .', c));
const stab = (c: Chord): string => twice(fill('C . . C . . . . . . C . . C . .', { C: c.c }));
const BASS = per(CYCLE, bass);
const ARP = per(CYCLE, arp);
const STAB = per(CYCLE, stab);
const LEAD = bars(
  'E5 - - - - - - - G5 - - - F#5 - - -',
  'E5 - - - - - - - . . . . B4 - D5 -',
  'F5 - - - - - - - A5 - - - G5 - - -',
  'F5 - - - - - - - . . . . C5 - E5 -',
  'B5 - - - - - - - G5 - - - F#5 - - -',
  'E5 - - - - - - - . . . . E5 - F#5 -',
  'D#5 - - - - - - - F#5 - - - A5 - - -',
  'C6 - - - - - B5 - - - - - - - . .',
);
const ROLL = '. . . . s . . . s . s . s s s s';
const TOMS = 'K . . . K . . . K . . t K . t t';

export const core: SongDef = {
  id: 'core',
  bpm: 128,
  stepsPerBeat: 4,
  delay: { steps: 3, feedback: 0.3, tone: 3000 },
  chords: {
    Em9: 'G3 B3 D4 F#4',
    Fmaj7: 'A3 B3 C4 E4',
    B7b9: 'A3 C4 D#4 F#4',
  },
  p1: {
    vol: 0.13,
    wave: 'saw',
    cutoff: 2200,
    q: 1.5,
    attack: 0.01,
    decay: 0.3,
    sustain: 0.7,
    release: 0.12,
    vibrato: 14,
    vibratoDelay: 0.25,
    send: 0.35,
  },
  p2: {
    vol: 0.17,
    duty: 0.25,
    cutoff: 1800,
    q: 2,
    envAmt: 1.2,
    envDecay: 0.07,
    lfoBars: 4,
    lfoDepth: 0.6,
    attack: 0.002,
    decay: 0.08,
    sustain: 0,
    release: 0.02,
    send: 0.3,
  },
  tri: {
    vol: 0.41,
    wave: 'saw',
    cutoff: 300,
    q: 3,
    envAmt: 1.8,
    envDecay: 0.08,
    attack: 0.003,
    decay: 0.09,
    sustain: 0.4,
    release: 0.02,
    duck: 0.5,
  },
  stab: {
    vol: 0.11,
    wave: 'saw',
    cutoff: 1000,
    q: 2,
    envAmt: 1.8,
    envDecay: 0.12,
    attack: 0.003,
    decay: 0.12,
    sustain: 0,
    release: 0.03,
    send: 0.35,
    duck: 0.2,
  },
  pad: {
    chordNotes: 3,
    vol: 0.08,
    wave: 'saw',
    cutoff: 500,
    q: 2,
    attack: 0.5,
    decay: 0.5,
    sustain: 0.85,
    release: 0.4,
    duck: 0.65,
  },
  drums: 0.55,
  patterns: {
    I: {
      p2: bars(arp(EM), arp(EM)),
      kick: drumBars(KICK, 4, KICK_PUSH),
      hat: drumBars(HAT_OFF, 4),
      noise: uplift(4),
      sweep: { p2: [-2, 0] },
    },
    A: {
      tri: BASS,
      p2: ARP,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_TIGHT, 8),
    },
    B: {
      tri: BASS,
      p2: ARP,
      stab: STAB,
      p1: LEAD,
      kick: drumBars(KICK, 8, TOMS),
      clap: drumBars(CLAP, 8, CLAP_FILL),
      hat: drumBars(HAT_16, 8),
    },
    C: {
      pad: bars(hold('Em9', 2), hold('B7b9', 2)),
      p2: bars(arp(EM), arp(B7)),
      kick: drumBars(DUCK, 4),
      clap: bars(rests(3), ROLL),
      noise: uplift(4),
      sweep: { pad: [-1, 1.2], p2: [-2, 0.5] },
    },
    D: {
      tri: BASS,
      p2: ARP,
      stab: STAB,
      p1: LEAD,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8, CLAP_FILL),
      hat: drumBars(HAT_16, 8),
      noise: crash(8),
    },
    E: {
      tri: BASS,
      p2: ARP,
      stab: STAB,
      kick: drumBars(KICK, 8, TOMS),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
    },
  },
  order: ['I', 'A', 'B', 'C', 'D', 'E'],
  loop: 1,
};
