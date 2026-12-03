// Capsules: a 14×8 pill per effect, color-coded, with a white letter on a darker label
// plate. The pill rolls about its long axis: a highlight band walks down the end caps
// over four frames while the letter stays put so it is always readable.
import {
  BLUE,
  CYAN,
  MAGENTA,
  MINT,
  ORANGE,
  PINK,
  VIOLET,
  WHITE,
  YELLOW,
  type NeonRamp,
} from '../gfx/palette';
import { defineSprite, gridRows } from '../gfx/sprite';
import { over, paint, rampPal } from './grid';

const W = 14;
const H = 8;

const PILL = gridRows(`
  ..oooooooooo..
  .oxxxxxxxxxxo.
  oxxxxxxxxxxxxo
  oxxxxxxxxxxxxo
  oxxxxxxxxxxxxo
  oxxxxxxxxxxxxo
  .oxxxxxxxxxxo.
  ..oooooooooo..
`);

// 6×5 glyphs, drawn at (4, 1).
const LETTERS: Readonly<Record<string, string>> = {
  M: `
    w....w
    ww..ww
    w.ww.w
    w....w
    w....w`,
  W: `
    w....w
    w....w
    w.ww.w
    ww..ww
    w....w`,
  O: `
    .wwww.
    w....w
    w....w
    w....w
    .wwww.`,
  B: `
    wwwww.
    w....w
    wwwww.
    w....w
    wwwww.`,
  S: `
    .wwwww
    w.....
    .wwww.
    .....w
    wwwww.`,
  F: `
    wwwwww
    w.....
    wwwww.
    w.....
    w.....`,
  C: `
    .wwwww
    w.....
    w.....
    w.....
    .wwwww`,
  heart: `
    .w..w.
    wwwwww
    wwwwww
    .wwww.
    ..ww..`,
};

function pill(frame: number, letter: string): string {
  // Band center walks 1 → 5.5 so frame 3 flows back into frame 0.
  const c = 1 + frame * 1.5;
  const body = paint(W, H, (x, y) => {
    const ch = (PILL[y] as string)[x] as string;
    if (ch !== 'x') return ch;
    const dist = Math.abs(y - c);
    // A darker label plate behind the glyph keeps white letters readable on every hue,
    // yellow and mint included; the band only brushes it.
    if (x >= 3 && x <= 10) return dist <= 0.5 && (y === 1 || y === 6) ? 'b' : 'd';
    if (dist <= 0.5) return 'h';
    return dist <= 1.5 ? 'l' : 'b';
  });
  return over(body, LETTERS[letter] as string, 4, 1);
}

const CAPSULES: readonly (readonly [string, string, NeonRamp])[] = [
  ['multiball', 'M', CYAN],
  ['wide', 'W', BLUE],
  ['overcharge', 'O', YELLOW],
  ['barrier', 'B', MINT],
  ['slow', 'S', VIOLET],
  ['fire', 'F', ORANGE],
  ['catch', 'C', MAGENTA],
  ['life', 'heart', PINK],
];

for (const [name, letter, r] of CAPSULES) {
  defineSprite(`capsule_${name}`, {
    palette: rampPal(r, WHITE),
    frames: [0, 1, 2, 3].map((f) => pill(f, letter)),
  });
}
