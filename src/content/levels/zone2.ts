import { defineLevel } from './build';
import type { LevelDef } from './types';

const UP = -Math.PI / 2;
const RIGHT = 0;
const LEFT = Math.PI;

// Zone 2, Chrome Lagoon. Vents, steel that funnels the jet, and caches.
export const ZONE2: readonly LevelDef[] = [
  // Islands over rippling water. Two opposed vents turn the open water below
  // into one slow gyre: ride it instead of fighting it.
  defineLevel(2, {
    id: '2-1',
    name: 'LAGOON DRIFT',
    ballSpeed: 190,
    capsuleRate: 0.12,
    rows: [
      '............',
      '.eee.dd.eee.',
      'e222edde222e',
      '.eeeKddKeee.',
      '............',
      'dd.eeeeee.dd',
      'dd.e2PP2e.dd',
      'dd.eeeeee.dd',
      '............',
      '.e.d.ee.d.e.',
    ],
    devices: [
      { kind: 'vent', x: 8, y: 236, dir: RIGHT, power: 110 },
      { kind: 'vent', x: 232, y: 176, dir: LEFT, power: 110 },
    ],
  }),
  // A steel-walled canal up the middle with an updraft in it: put the ball in
  // the mouth and it is carried to the caches at the top.
  defineLevel(2, {
    id: '2-2',
    name: 'STEEL CANAL',
    ballSpeed: 193,
    capsuleRate: 0.12,
    rows: [
      'dddddddddddd',
      'd2d2dKKd2d2d',
      'dddd....dddd',
      'eee#....#eee',
      'eee#.PP.#eee',
      'eee#....#eee',
      '...#....#...',
      'fff#....#fff',
      'fff......fff',
    ],
    devices: [{ kind: 'vent', x: 120, y: 106, dir: UP, power: 130 }],
  }),
  // One big chrome palm on a steel trunk that splits the field in two. A
  // crosswind under the fronds carries the ball from one side to the other.
  defineLevel(2, {
    id: '2-3',
    name: 'CHROME PALM',
    ballSpeed: 196,
    capsuleRate: 0.12,
    rows: [
      '..dd....dd..',
      '.d22d..d22d.',
      'd..d2dd2d..d',
      '....d22d....',
      '.K..d##d..K.',
      '.....##.....',
      '.....##.....',
      'ee...##...ee',
      'eee..##..eee',
      'eeeed22deeee',
    ],
    devices: [{ kind: 'vent', x: 10, y: 190, dir: RIGHT, power: 120 }],
  }),
  // A steel sluice with three gates. The outer two have vents under them that
  // lift the ball through; the middle one is yours to hit with the jet.
  defineLevel(2, {
    id: '2-4',
    name: 'TIDAL GATE',
    ballSpeed: 199,
    capsuleRate: 0.11,
    rows: [
      'eeeeeeeeeeee',
      'e2e2e22e2e2e',
      'ddddKddKdddd',
      'dddddddddddd',
      '............',
      '##.##..##.##',
      '............',
      '.ff..PP..ff.',
      '.ff..ff..ff.',
    ],
    devices: [
      { kind: 'vent', x: 50, y: 180, dir: UP, power: 140 },
      { kind: 'vent', x: 190, y: 180, dir: UP, power: 140 },
    ],
  }),
  // Undertow core. It flings the ball sideways, so the walls are stacked with
  // bricks; side vents lift a dropped ball back up the stacks.
  defineLevel(2, {
    id: '2-5',
    name: 'DEEP UNDERTOW',
    boss: 'undertow',
    ballSpeed: 202,
    capsuleRate: 0.12,
    rows: [
      'e2e2eeee2e2e',
      'dddd....dddd',
      'K..........K',
      'ee........ee',
      '2e........e2',
      'ee........ee',
      '2e........e2',
      'ee........ee',
      'dd........dd',
      '.#...KK...#.',
      '...dd22dd...',
      '....dddd....',
    ],
    devices: [
      { kind: 'vent', x: 30, y: 230, dir: UP, power: 100 },
      { kind: 'vent', x: 210, y: 230, dir: UP, power: 100 },
    ],
  }),
];
