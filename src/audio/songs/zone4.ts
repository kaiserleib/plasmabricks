import { rep } from '../notes';
import type { SongDef } from '../song';
import {
  bars,
  CLAP,
  crash,
  drumBars,
  DUCK,
  fill,
  HAT_16,
  HAT_TICK,
  HAT_TIGHT,
  hold,
  KICK,
  KICK_PUSH,
  REST_BAR,
  rests,
  uplift,
} from './kit';

// Zone 4, "Blackout Grid": dark, minimal, techy G minor at 126 bpm, straight.
//
// Almost no harmony: six bars of Gm7 and two of Abmaj7, the Phrygian bII a
// semitone above the tonic, which is all the darkness it needs. Few parts, each
// a short cell that repeats: a muffled square bass rolling in pairs between the
// kicks (with an Ab neighbor note), a one-note blip sequence, one chord hit
// every two bars thrown into a long echo, a rim figure, tight hats, no open hat
// until the drop.
//
// Form, 8 bars each (15.2 s): I intro (kick, rim, blips) | A + bass and hats |
// B + clap and chord hits | C + lead | D breakdown (drone, blips) | E drop.
// The loop is A..E: 40 bars = 76.2 s.
const G = { R: 'G2', n: 'Ab2' };
const AB = { R: 'Ab2', n: 'G2' };
const BASS_BAR = '. . R R . . R R . . R R . n R .';
const BASS = bars(rep(fill(BASS_BAR, G), 6), rep(fill(BASS_BAR, AB), 2));

const BLIP_X = 'G4 . . G4 . . Bb4 . . . G4 . . . F4 .';
const BLIP_Y = 'G4 . . G4 . . Bb4 . . . D5 . . C5 . .';
const BLIP_AB = 'Ab4 . . Ab4 . . C5 . . . Ab4 . . . G4 .';
const BLIPS = bars(BLIP_X, BLIP_Y, BLIP_X, BLIP_Y, BLIP_X, BLIP_Y, BLIP_AB, BLIP_AB);

const HIT = (c: string): string =>
  bars(fill('. . . . . . . C . . . . . . . .', { C: c }), REST_BAR);
const STAB = bars(HIT('Gm7'), HIT('Gm7'), HIT('Gm7'), HIT('Abmaj7'));
const PAD = bars(hold('Gm11', 6), hold('Abmaj7', 2));
// D against the Ab chord is its #11: it hangs unresolved until the loop turns over.
const LEAD = bars(
  'D5 - - - - - - - Eb5 - - - D5 - - -',
  '- - - - . . . . . . . . . . . .',
  rests(2),
  'D5 - - - - - - - F5 - - - Eb5 - - -',
  'D5 - - - - - - - . . . . . . . .',
  'C5 - - - - - - - Eb5 - - - - - - -',
  'D5 - - - - - - - - - - - . . . .',
);
const RIM = '. . . r . . . . . r . . r . . .';

export const zone4: SongDef = {
  id: 'zone4',
  bpm: 126,
  stepsPerBeat: 4,
  delay: { steps: 3, feedback: 0.55, tone: 2000 },
  chords: {
    Gm7: 'Bb3 D4 F4',
    Abmaj7: 'Ab3 C4 Eb4 G4',
    Gm11: 'G3 D4 F4 C5',
  },
  p1: {
    vol: 0.12,
    wave: 'square',
    cutoff: 1400,
    q: 2,
    attack: 0.04,
    decay: 0.5,
    sustain: 0.7,
    release: 0.3,
    vibrato: 8,
    vibratoDelay: 0.5,
    send: 0.45,
  },
  p2: {
    vol: 0.26,
    duty: 0.125,
    cutoff: 1600,
    q: 3,
    lfoBars: 8,
    lfoDepth: 1,
    attack: 0.002,
    decay: 0.07,
    sustain: 0,
    release: 0.02,
    send: 0.4,
  },
  tri: {
    vol: 0.28,
    wave: 'square',
    cutoff: 210,
    q: 2.5,
    envAmt: 1.4,
    envDecay: 0.09,
    attack: 0.004,
    decay: 0.1,
    sustain: 0.5,
    release: 0.03,
    duck: 0.55,
  },
  stab: {
    vol: 0.18,
    wave: 'saw',
    cutoff: 700,
    q: 3,
    envAmt: 1.8,
    envDecay: 0.2,
    attack: 0.003,
    decay: 0.18,
    sustain: 0,
    release: 0.04,
    send: 0.8,
    duck: 0.2,
  },
  pad: {
    chordNotes: 3,
    vol: 0.07,
    wave: 'saw',
    cutoff: 420,
    q: 3,
    lfoBars: 8,
    lfoDepth: 0.8,
    attack: 0.8,
    decay: 0.8,
    sustain: 0.85,
    release: 0.6,
    duck: 0.65,
  },
  drums: 0.55,
  patterns: {
    I: {
      p2: BLIPS,
      kick: drumBars(KICK, 8, KICK_PUSH),
      hat: bars(rests(4), drumBars(HAT_TICK, 4)),
      noise: drumBars(RIM, 8),
      sweep: { p2: [-1.5, 0] },
    },
    A: {
      tri: BASS,
      p2: BLIPS,
      kick: drumBars(KICK, 8),
      hat: drumBars(HAT_TIGHT, 8),
      noise: drumBars(RIM, 8),
    },
    B: {
      tri: BASS,
      p2: BLIPS,
      stab: STAB,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_TIGHT, 8),
      noise: drumBars(RIM, 8),
    },
    C: {
      tri: BASS,
      p2: BLIPS,
      stab: STAB,
      p1: LEAD,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_TIGHT, 8),
      noise: drumBars(RIM, 8),
    },
    D: {
      pad: PAD,
      p2: BLIPS,
      stab: STAB,
      kick: drumBars(DUCK, 8),
      hat: bars(rests(4), drumBars(HAT_TICK, 4)),
      noise: uplift(8),
      sweep: { pad: [-1, 1], p2: [-2, 0] },
    },
    E: {
      tri: BASS,
      p2: BLIPS,
      stab: STAB,
      pad: PAD,
      p1: LEAD,
      kick: drumBars(KICK, 8, KICK_PUSH),
      clap: drumBars(CLAP, 8),
      hat: drumBars(HAT_16, 8),
      noise: crash(8),
    },
  },
  order: ['I', 'A', 'B', 'C', 'D', 'E'],
  loop: 1,
};
