import { defineLevel } from './build';
import type { LevelDef } from './types';

// Zone 3, Laser Bazaar. Vortices, bombs, prisms and bumpers.
export const ZONE3: readonly LevelDef[] = [
  // Crossed laser beams. A counter-rotating vortex pair below makes an updraft
  // on the center line that feeds the ball into the crossing.
  defineLevel(3, {
    id: '3-1',
    name: 'LASER FAN',
    ballSpeed: 205,
    capsuleRate: 0.11,
    rows: [
      'ff...aa...ff',
      '.ff..aa..ff.',
      '..ff.MM.ff..',
      '...ffaaff...',
      'aa..ffff..aa',
      '.aa..BB..aa.',
      '..aa.ff.aa..',
      '...aa..aa...',
      '....a..a....',
    ],
    devices: [
      { kind: 'vortex', x: 60, y: 190, spin: -1, radius: 40, power: 120 },
      { kind: 'vortex', x: 180, y: 190, spin: 1, radius: 40, power: 120 },
    ],
  }),
  // Market stalls, each with a bomb in the middle: one good hit takes a whole
  // stall. Two bumpers keep the ball lively underneath.
  defineLevel(3, {
    id: '3-2',
    name: 'BOOM BAZAAR',
    ballSpeed: 208,
    capsuleRate: 0.11,
    rows: [
      'fff.aaaa.fff',
      'fBf.aBBa.fBf',
      'fff.aaaa.fff',
      '............',
      '.ccc.22.ccc.',
      '.cBc.22.cBc.',
      '.ccc.22.ccc.',
      '............',
      'fff.aaaa.fff',
      'fBf.aBBa.fBf',
      'fff.aaaa.fff',
    ],
    devices: [
      { kind: 'bumper', x: 60, y: 200 },
      { kind: 'bumper', x: 180, y: 200 },
    ],
  }),
  // A skyline with prism windows over a dashed street, and a pinball triangle
  // of bumpers on the pavement.
  defineLevel(3, {
    id: '3-3',
    name: 'NEON SKYLINE',
    ballSpeed: 211,
    capsuleRate: 0.1,
    rows: [
      '............',
      '..f......a..',
      '..f..cc..a..',
      '.fff.cc.aaa.',
      '.fMf.cc.aMa.',
      '.fff2cc2aaa.',
      'ffff2cc2aaaa',
      'fKff2MM2aaKa',
      '............',
      'e.e.e.e.e.e.',
    ],
    devices: [
      { kind: 'bumper', x: 70, y: 190 },
      { kind: 'bumper', x: 170, y: 190 },
      { kind: 'bumper', x: 120, y: 225 },
    ],
  }),
  // Two vaults with a vortex inside each: a ball that gets in through the
  // floor slot is spun around the walls. Steel corners keep the vaults standing.
  defineLevel(3, {
    id: '3-4',
    name: 'VORTEX VAULT',
    ballSpeed: 214,
    capsuleRate: 0.1,
    rows: [
      '#fff#..#aaa#',
      'f...f..a...a',
      'B...fMMa...B',
      'f...f..a...a',
      'ff.ff..aa.aa',
      '............',
      '..cc2332cc..',
      '..cc2BB2cc..',
      '...cc22cc...',
    ],
    devices: [
      { kind: 'vortex', x: 50, y: 58, spin: 1, radius: 30, power: 140 },
      { kind: 'vortex', x: 190, y: 58, spin: -1, radius: 30, power: 140 },
      { kind: 'bumper', x: 120, y: 200 },
    ],
  }),
  // Strobe core. Obsidian pillars down the walls, bombs in the altar below,
  // and two small vortices that curl a falling ball back toward the middle.
  defineLevel(3, {
    id: '3-5',
    name: 'STROBE SHRINE',
    boss: 'strobe',
    ballSpeed: 217,
    capsuleRate: 0.11,
    rows: [
      'afafaffafafa',
      '.M..a22a..M.',
      'f..........f',
      'af........fa',
      '3f........f3',
      'af........fa',
      '3f........f3',
      'af........fa',
      'f..........f',
      '..B.c..c.B..',
      '.aaacBBcaaa.',
      '..f.c22c.f..',
    ],
    devices: [
      { kind: 'vortex', x: 40, y: 200, spin: -1, radius: 32, power: 110 },
      { kind: 'vortex', x: 200, y: 200, spin: 1, radius: 32, power: 110 },
    ],
  }),
];
