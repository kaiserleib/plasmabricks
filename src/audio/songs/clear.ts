import type { SongDef } from '../song';
import { bars, CLAP_FILL, hold, KICK } from './kit';
import { zone1 } from './zone1';

// Level clear: two bars of D major house at 124 bpm (3.9 s) on zone 1's
// instruments. IVmaj9 to Imaj9: a bar of stabs under a rising arpeggio, then
// the tonic chord lands with a crash and rings into the echo. Doesn't loop.
export const clear: SongDef = {
  ...zone1,
  id: 'clear',
  bpm: 124,
  swing: 0,
  chords: {
    Gmaj9: 'B3 D4 F#4 A4',
    Dmaj9: 'F#4 A4 C#5 E5',
  },
  patterns: {
    F: {
      p2: bars(
        'B4 D5 F#5 A5 D5 F#5 A5 B5 F#5 A5 B5 D6 A5 B5 D6 F#6',
        'E6 . . C#6 . . A5 . . . F#5 . . . . .',
      ),
      p1: bars('. . . . . . . . . . . . A5 - B5 -', 'D6 - - - - - - - - - - - . . . .'),
      stab: bars(
        'Gmaj9 . . Gmaj9 . . Gmaj9 . . . Gmaj9 . . . . .',
        'Dmaj9 . . . . . Dmaj9 . . . . . . . . .',
      ),
      pad: bars('. . . . . . . . . . . . . . . .', 'Dmaj9 - - - - - - - - - - - . . . .'),
      tri: bars('. . G2 - . . G2 - . . A2 - . . A2 -', hold('D2', 1)),
      kick: bars(KICK, 'K . . . . . . . . . . . . . . .'),
      clap: bars(CLAP_FILL, '. . . . . . . . . . . . . . . .'),
      hat: bars('x x O x x x O x x x O x x x O x', '. . . . . . . . . . . . . . . .'),
      noise: bars('. . . . . . . . . . . . . . . .', 'c . . . . . . . . . . . . . . .'),
    },
  },
  order: ['F'],
  loop: -1,
};
