import type { LevelDef } from './types';

export type { DeviceDef, LevelDef } from './types';

/** Campaign order. T15 replaces this with the 20 campaign levels. */
export const LEVELS: readonly LevelDef[] = [
  {
    id: 'test',
    name: 'TEST PATTERN',
    zone: 1,
    rows: [
      '............',
      '.aaaaaaaaaa.',
      '.bb2bPPb2bb.',
      '.cccc##cccc.',
      '.ddBddddBdd.',
      '.eeeMeeMeee.',
      '.ffKffffKff.',
    ],
    devices: [{ kind: 'vortex', x: 120, y: 200, spin: 1, radius: 40 }],
    ballSpeed: 150,
    song: 'zone1',
    bg: 'zone1',
  },
];
