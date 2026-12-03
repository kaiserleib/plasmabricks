import { cellsOf, defineLevel } from './build';
import type { LevelDef } from './types';

const UP = -Math.PI / 2;
const RIGHT = 0;
const LEFT = Math.PI;

// The Mainframe's batteries are the four plasma cells in this layout: one in
// each corner, behind a steel post, opened from the arena side.
const MAINFRAME_ROWS = [
  'e3ee2dd2ee3e',
  'dP#d....d#Pd',
  'ee........ee',
  '3e........e3',
  'e#........#e',
  'de........ed',
  'e#........#e',
  '3e........e3',
  'ee........ee',
  'dP#......#Pd',
  'e2e.f22f.e2e',
  '....ffff....',
] as const;

/** Lattice cells of the four battery bricks on 4-5; the Mainframe is shielded while any stands. */
export const MAINFRAME_BATTERIES: readonly { col: number; row: number }[] = cellsOf(
  MAINFRAME_ROWS,
  'P',
);

// Zone 4, Midnight Mainframe. Everything so far, pulsing devices, steel mazes.
export const ZONE4: readonly LevelDef[] = [
  // A circuit board: obsidian chips, steel traces, and two vents that pulse out
  // of step, so the crosswind keeps changing sides.
  defineLevel(4, {
    id: '4-1',
    name: 'CIRCUIT TRACE',
    ballSpeed: 220,
    capsuleRate: 0.1,
    rows: [
      'eeee.dd.eeee',
      'e33e.dd.e33e',
      'eeee.dd.eeee',
      '.#........#.',
      '.#.dKddKd.#.',
      '.#.d####d.#.',
      '...dddddd...',
      '##........##',
      '..e.PeeP.e..',
      '..e#e..e#e..',
      '..e.e..e.e..',
    ],
    devices: [
      { kind: 'vent', x: 10, y: 190, dir: RIGHT, power: 150, on: 2, off: 2 },
      { kind: 'vent', x: 230, y: 230, dir: LEFT, power: 150, on: 3, off: 2 },
    ],
  }),
  // Equalizer bars with peak markers floating above them. The vent in the
  // middle gap thumps on the beat; bumpers sit under the outer bars.
  defineLevel(4, {
    id: '4-2',
    name: 'BASS LEVELS',
    ballSpeed: 223,
    capsuleRate: 0.1,
    rows: [
      '...PP.......',
      '............',
      '...aa..PP...',
      '...aa.......',
      'PP.aa..aa...',
      '...cc..cc.PP',
      'cc.cc..cc...',
      'cc.cc..cc.cc',
      'dd.dd..dd.dd',
      'dd.dd..dd.dd',
      'dd.dd..dd.dd',
      '22#22..22#22',
    ],
    devices: [
      { kind: 'vent', x: 120, y: 205, dir: UP, power: 170, on: 1.5, off: 1.5 },
      { kind: 'bumper', x: 40, y: 200 },
      { kind: 'bumper', x: 200, y: 200 },
    ],
  }),
  // Three steel decks with staggered gaps: middle, left, right. A steady vent
  // lifts the ball through the left gap, a pulsing one through the right.
  defineLevel(4, {
    id: '4-3',
    name: 'FIRE WALL',
    ballSpeed: 226,
    capsuleRate: 0.09,
    rows: [
      'eeeeeeeeeeee',
      'e2eKe22eKe2e',
      '##########..',
      'dddddddddd..',
      'dd2dMddM2d..',
      '..##########',
      '..ffffffffff',
      '..f3fBffBf3f',
      '####....####',
      '..ddPddPdd..',
    ],
    devices: [
      { kind: 'vent', x: 20, y: 118, dir: UP, power: 150 },
      { kind: 'vent', x: 220, y: 76, dir: UP, power: 150, on: 2.5, off: 1.5 },
    ],
  }),
  // A microchip: steel pins, a cyan package, an obsidian die at its heart.
  // Pulsing vortices at the lower corners and a bumper under the chip.
  defineLevel(4, {
    id: '4-4',
    name: 'MIDNIGHT CHIP',
    ballSpeed: 229,
    capsuleRate: 0.09,
    rows: [
      '..d.d..d.d..',
      '..#.#..#.#..',
      '..eeeeeeee..',
      'd#e3ffff3e#d',
      '..ef2PP2fe..',
      'd#efB33Bfe#d',
      '..ef2MM2fe..',
      'd#e3ffff3e#d',
      '..eeeeeeee..',
      '..#.#..#.#..',
      '..d.d..d.d..',
    ],
    devices: [
      { kind: 'vortex', x: 40, y: 195, spin: -1, radius: 36, power: 150, on: 3, off: 2 },
      { kind: 'vortex', x: 200, y: 195, spin: 1, radius: 36, power: 150, on: 3, off: 2 },
      { kind: 'bumper', x: 120, y: 200 },
    ],
  }),
  // Mainframe core. No devices: the boss runs its own vents.
  defineLevel(4, {
    id: '4-5',
    name: 'ZERO HOUR',
    boss: 'mainframe',
    ballSpeed: 232,
    capsuleRate: 0.1,
    rows: MAINFRAME_ROWS,
  }),
];
