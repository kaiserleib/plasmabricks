import type { SongDef } from '../song';
import { bars, hold, REST_BAR } from './kit';
import { title } from './title';

// Game over: three bars of D minor at 118 bpm (6.1 s) on the title's
// instruments, no drums past the first hit. i9 - VImaj7 - i(add9): the lead
// falls a full octave by step and third and comes to rest on the tonic while
// the pads close their filter. Doesn't loop.
export const gameover: SongDef = {
  ...title,
  id: 'gameover',
  bpm: 118,
  swing: 0,
  chords: {
    Dm9: 'F3 A3 C4 E4',
    Bbmaj7: 'F3 A3 Bb3 D4',
    Dm: 'D3 F3 A3 E4',
  },
  patterns: {
    F: {
      p1: bars(
        'A5 - - - F5 - - - E5 - - - D5 - - -',
        'A4 - - - - - - - C5 - - - Bb4 - - -',
        'D5 - - - - - - - - - - - . . . .',
      ),
      p2: bars(
        '. . D5 . . . A4 . . . F4 . . . . .',
        '. . D5 . . . Bb4 . . . F4 . . . . .',
        REST_BAR,
      ),
      pad: bars(hold('Dm9'), hold('Bbmaj7'), 'Dm - - - - - - - - - - - - - . .'),
      tri: bars(hold('D2'), hold('Bb1'), 'D2 - - - - - - - - - - - . . . .'),
      kick: bars('K . . . . . . . . . . . . . . .', 'd . . . . . . . . . . . . . . .', REST_BAR),
      noise: bars('. . . . . . . . . . . . t . . .', REST_BAR, REST_BAR),
      sweep: { pad: [0.6, -1.2] },
    },
  },
  order: ['F'],
  loop: -1,
};
