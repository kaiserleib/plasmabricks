import { defineLevel } from './build';
import type { LevelDef } from './types';

// Zone 1, Sunset Strip. No devices: the player learns the jet and the intake
// on open fields. Plasma cells arrive in 1-2, chrome in 1-3.
export const ZONE1: readonly LevelDef[] = [
  // A half sun on a broken horizon. Wide open sides, nothing to learn but the jet.
  defineLevel(1, {
    id: '1-1',
    name: 'FIRST LIGHT',
    ballSpeed: 150,
    capsuleRate: 0.14,
    rows: [
      '............',
      '............',
      '....cccc....',
      '...cbbbbc...',
      '..cbbaabbc..',
      '.cbbaaaabbc.',
      '.cbaaaaaabc.',
      '............',
      'ff.ff..ff.ff',
    ],
  }),
  // Two palms and a low sun between them. The sun's plasma cells burst open
  // the lane between the trunks.
  defineLevel(1, {
    id: '1-2',
    name: 'PALM DRIVE',
    ballSpeed: 154,
    capsuleRate: 0.14,
    rows: [
      '............',
      '.d.d....d.d.',
      'ddddd..ddddd',
      'd.b.d..d.b.d',
      '..b......b..',
      '..b..aa..b..',
      '..b.aPPa.b..',
      'ccbcaaaacbcc',
    ],
  }),
  // Three rolling waves with chrome crests. The troughs are pockets a jet can
  // hold the ball in.
  defineLevel(1, {
    id: '1-3',
    name: 'NEON TIDE',
    ballSpeed: 158,
    capsuleRate: 0.13,
    rows: [
      '............',
      '.ee......ee.',
      'e22e....e22e',
      'e..ee..ee..e',
      '....eeee....',
      '.dd......dd.',
      'd22d....d22d',
      'd..dd..dd..d',
      '....dPPd....',
      '.ff......ff.',
      'f..ff..ff..f',
      '....ffff....',
    ],
  }),
  // A cut gem: a chrome band around a plasma heart. Crack the band, light the
  // heart, and the burst throws the ball back out.
  defineLevel(1, {
    id: '1-4',
    name: 'PINK DIAMOND',
    ballSpeed: 161,
    capsuleRate: 0.13,
    rows: [
      '.....aa.....',
      '....abba....',
      '...ab22ba...',
      '..ab2cc2ba..',
      '.ab2cPPc2ba.',
      '.ab2cPPc2ba.',
      '..ab2cc2ba..',
      '...ab22ba...',
      '....abba....',
      '.....aa.....',
    ],
  }),
  // Sunspot core. A corona above, flares down the walls, and a shelf of bricks
  // underneath that shelters the ball from the downdraft until it is spent.
  defineLevel(1, {
    id: '1-5',
    name: 'SOLAR FLARE',
    boss: 'sunspot',
    ballSpeed: 164,
    capsuleRate: 0.13,
    rows: [
      'cc.bb..bb.cc',
      '.cbbaaaabbc.',
      '..b......b..',
      'a..........a',
      'aa........aa',
      '2a........a2',
      'aa........aa',
      'a..........a',
      '............',
      '..bP.cc.Pb..',
      '.bbccccccbb.',
      '..2aa..aa2..',
    ],
  }),
];
