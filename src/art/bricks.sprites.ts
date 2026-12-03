// Bricks: 20×12 cells with the 1 px lattice gap baked into the right column and bottom
// row, so the art is 19×11 and a sprite centered on brickCenterX/Y tiles cleanly.
import {
  CHROME,
  CYAN,
  MAGENTA,
  MINT,
  OBSIDIAN,
  ORANGE,
  PINK,
  STEEL,
  VIOLET,
  WHITE,
  YELLOW,
  mix,
  type NeonRamp,
} from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { over, paint, rampPal } from './grid';

// ---------------------------------------------------------------------------
// The six neon standards: one gel-tube grid, six ramps. Dark same-hue outline, saturated
// rim, a lighter core band and a white-hot glint at the top-left.

const NEON_BRICK = `
  .ooooooooooooooooo..
  olhhhhhhhhhhhhhllbo.
  ohwwhlllllllllllbbo.
  ohwllllllllllllbbdo.
  ohllbbbbbbbbbbbbbdo.
  olbbbbbbbbbbbbbbbdo.
  olbbbbblllllllbbbdo.
  olbbllllllllllllbdo.
  obbbbbbbbbbbbbbbddo.
  obddddddddddddddddo.
  .ooooooooooooooooo..
  ....................
`;

const STANDARDS: readonly (readonly [string, NeonRamp])[] = [
  ['pink', PINK],
  ['orange', ORANGE],
  ['yellow', YELLOW],
  ['mint', MINT],
  ['cyan', CYAN],
  ['violet', VIOLET],
];
for (const [name, r] of STANDARDS) {
  defineSprite(`brick_${name}`, { palette: rampPal(r, WHITE), frames: [NEON_BRICK] });
}

// ---------------------------------------------------------------------------
// Chrome: a mirror bar. Cyan-tinted sky on top, a hard dark horizon, pink-tinted ground.

const CHROME_PAL = {
  ...rampPal(CHROME, WHITE),
  c: mix(CHROME.hot, CYAN.base, 0.35),
  p: mix(CHROME.light, PINK.base, 0.35),
  k: OBSIDIAN.dark,
};

const CHROME_BRICK = `
  .ooooooooooooooooo..
  owwwwwwwwwwwwwwwhlo.
  owhhhhhhcccccccclbo.
  ohccccccccclllllbbo.
  ohcclllllbbbbbbbbdo.
  olbbbbbdddddddddddo.
  oddddddddhhhhhhhhlo.
  odhhhhhhhhhllllppbo.
  ohhlllllppppppbbbdo.
  olpppppbbbbbbbddddo.
  .ooooooooooooooooo..
  ....................
`;

const CHROME_CRACK = `
  ....................
  .........k..........
  ........kw..........
  ........kw..........
  .......kkw..........
  ......kwkkw.........
  .....kw..kw.........
  .........kkw........
  ..........kw........
  ..........kw........
  ....................
`;

defineSprite('brick_chrome', {
  palette: CHROME_PAL,
  frames: [CHROME_BRICK, over(CHROME_BRICK, CHROME_CRACK)],
});

// ---------------------------------------------------------------------------
// Obsidian: black glass with a violet edge sheen. Cracks glow, brighter as it weakens.

const OBSIDIAN_PAL = {
  ...rampPal(OBSIDIAN, WHITE),
  m: MAGENTA.base,
  v: VIOLET.light,
};

const OBSIDIAN_BRICK = `
  .ooooooooooooooooo..
  ollllllllllllllbbdo.
  olhbbbbbbbbbbbbbddo.
  olbbbbddddddddddddo.
  olbdddddddddlddddoo.
  obdddddddddlbdddooo.
  obddddddddlbddddooo.
  obdddlddddbdddddooo.
  obddlbdddddddddoooo.
  odddddooooooooooooo.
  .ooooooooooooooooo..
  ....................
`;

const OBSIDIAN_CRACK_1 = `
  ....................
  ....................
  ............m.......
  ...........mv.......
  ...........m........
  ..........mvm.......
  .........m...m......
  .............m......
  ....................
  ....................
  ....................
`;

const OBSIDIAN_CRACK_2 = `
  ....................
  ............v.......
  ............w.......
  ...m.......vw.......
  ....mm.....w........
  ......vm..vwv.......
  .......vwww..wv.....
  ........v.....wm....
  .......m.......m....
  ......m.............
  ....................
`;

defineSprite('brick_obsidian', {
  palette: OBSIDIAN_PAL,
  frames: [
    OBSIDIAN_BRICK,
    over(OBSIDIAN_BRICK, OBSIDIAN_CRACK_1),
    over(OBSIDIAN_BRICK, OBSIDIAN_CRACK_2),
  ],
});

// ---------------------------------------------------------------------------
// Steel: dull riveted plate, no glow, so it reads as "can't break".

defineSprite('brick_steel', {
  palette: rampPal(STEEL, WHITE),
  frames: [
    `
  ooooooooooooooooooo.
  ollllllllllllllllbo.
  olhbbbbbbbbbbbbbhdo.
  olbobbbbbbbbbbbbodo.
  olbbbbbbbbbbbbbbbdo.
  olbbbbbbbbbbbbbbbdo.
  olbbbbbbbbbbbbbbbdo.
  olhbbbbbbbbbbbbbhdo.
  olbobbbbbbbbbbbbodo.
  obddddddddddddddddo.
  ooooooooooooooooooo.
  ....................
`,
  ],
});

// ---------------------------------------------------------------------------
// Plasma cell: a glass tank with plasma churning inside. The swirl is three summed
// sines whose phase advances a quarter turn per frame, so four frames loop exactly.

const CELL_FRAME = `
  .ooooooooooooooooo..
  occcccccccccccccclo.
  ocKKKKKKKKKKKKKKKlo.
  ocKKKKKKKKKKKKKKKlo.
  ocKKKKKKKKKKKKKKKlo.
  ocKKKKKKKKKKKKKKKlo.
  ocKKKKKKKKKKKKKKKlo.
  ocKKKKKKKKKKKKKKKlo.
  ocKKKKKKKKKKKKKKKlo.
  olllllllllllllllllo.
  .ooooooooooooooooo..
  ....................
`;

const SWIRL = 'kkkvvmmpPhw';

function cellFrame(f: number): string {
  const ph = (f / 4) * Math.PI * 2;
  const swirl = paint(15, 7, (x, y) => {
    const v =
      Math.sin(x * 0.45 + y * 0.3 - ph) +
      Math.sin(y * 0.7 + Math.sin(x * 0.35 + ph) * 1.5) +
      Math.sin((x - y) * 0.3 + ph);
    const t = (v + 3) / 6;
    return SWIRL[Math.min(SWIRL.length - 1, Math.floor(t * SWIRL.length))] as string;
  });
  // The glass glint stays put while the plasma moves behind it.
  return over(over(CELL_FRAME, swirl, 2, 2), 'ww\nw', 2, 2);
}

defineSprite('brick_cell', {
  palette: {
    o: CYAN.outline,
    l: CYAN.dark,
    c: CYAN.base,
    h: CYAN.hot,
    w: WHITE,
    K: OBSIDIAN.dark,
    k: OBSIDIAN.dark,
    v: VIOLET.dark,
    m: MAGENTA.base,
    p: PINK.base,
    P: PINK.light,
  },
  frames: [0, 1, 2, 3].map(cellFrame),
});

// ---------------------------------------------------------------------------
// Bomb: black casing, hazard chevrons, and a warning mark that pulses.

const BOMB_BRICK = `
  .ooooooooooooooooo..
  orrrrrrrrrrrrrrrrdo.
  orkkykkkkkkkkkykkdo.
  orkykkkkkkkkkkkykdo.
  orykkkkkkkkkkkkkydo.
  orkykkkkkkkkkkkykdo.
  orkkykkkkkkkkkykkdo.
  orkkkkkkkkkkkkkkkdo.
  orkkkkkkkkkkkkkkkdo.
  oddddddddddddddddoo.
  .ooooooooooooooooo..
  ....................
`;

const BOMB_MARK_DIM = `
  ..rrr..
  .rrbrr.
  .rrbrr.
  .rrbrr.
  .rrrrr.
  .rrbrr.
  ..rrr..
`;

const BOMB_MARK_LIT = `
  .bbbbb.
  bbywybb
  bbywybb
  bbywybb
  bbyyybb
  bbywybb
  .bbbbb.
`;

const BOMB_GLOW = `
  ....................
  ....................
  ....................
  ..b.............b...
  .b...............b..
  ..b.............b...
  ....................
`;

defineSprite('brick_bomb', {
  palette: {
    o: ORANGE.outline,
    k: OBSIDIAN.dark,
    d: mix(ORANGE.outline, ORANGE.dark, 0.5),
    r: ORANGE.dark,
    b: ORANGE.base,
    y: YELLOW.base,
    w: WHITE,
  },
  frames: [
    over(BOMB_BRICK, BOMB_MARK_DIM, 6, 2),
    over(over(BOMB_BRICK, BOMB_GLOW), BOMB_MARK_LIT, 6, 2),
  ],
});

// ---------------------------------------------------------------------------
// Prism: pastel rainbow bands sliding diagonally under a white bevel.

const PRISM_FRAME = `
  .ooooooooooooooooo..
  owwwwwwwwwwwwwwwwho.
  owKKKKKKKKKKKKKKKlo.
  owKKKKKKKKKKKKKKKlo.
  owKKKKKKKKKKKKKKKlo.
  owKKKKKKKKKKKKKKKlo.
  owKKKKKKKKKKKKKKKlo.
  owKKKKKKKKKKKKKKKlo.
  owKKKKKKKKKKKKKKKlo.
  ohlllllllllllllllbo.
  .ooooooooooooooooo..
  ....................
`;

const BANDS = 'pPyYmMcCvV';

function prismFrame(f: number): string {
  const bands = paint(15, 7, (x, y) => {
    // Ten 2 px bands = a 20 px period; 5 px per frame loops in exactly four frames.
    const i = Math.floor((x + y + 40 - f * 5) / 2) % BANDS.length;
    const sparkle = (x * 7 + y * 13 + f * 5) % 23 === 0;
    return sparkle ? 'w' : (BANDS[i] as string);
  });
  return over(PRISM_FRAME, bands, 2, 2);
}

defineSprite('brick_prism', {
  palette: {
    o: CHROME.dark,
    b: CHROME.base,
    l: CHROME.light,
    h: CHROME.hot,
    w: WHITE,
    K: WHITE,
    p: PINK.base,
    P: PINK.light,
    y: YELLOW.base,
    Y: YELLOW.light,
    m: MINT.base,
    M: MINT.light,
    c: CYAN.base,
    C: CYAN.light,
    v: VIOLET.base,
    V: VIOLET.light,
  },
  frames: [0, 1, 2, 3].map(prismFrame),
});

// ---------------------------------------------------------------------------
// Cache: a chrome-framed display case with a capsule inside; the capsule glints.

const CACHE_BRICK = `
  .ooooooooooooooooo..
  ohhhhhhhhhhhhhhhhlo.
  ohkkkkkkkkkkkkkkkbo.
  ohkkkkyyyyyyykkkkbo.
  ohkkkyPPPPPPPykkkbo.
  ohkkkypppppppykkkbo.
  ohkkkyqqqqqqqykkkbo.
  ohkkkkyyyyyyykkkkbo.
  olkkkkkkkkkkkkkkkbo.
  olbbbbbbbbbbbbbbbdo.
  .ooooooooooooooooo..
  ....................
`;

const CACHE_GLOW = `
  .Y.......Y.
  Y.ww......Y
  Y.........Y
  Y.........Y
  .Y.......Y.
`;

defineSprite('brick_cache', {
  palette: {
    o: CHROME.outline,
    d: CHROME.dark,
    b: CHROME.base,
    l: CHROME.light,
    h: CHROME.hot,
    k: OBSIDIAN.dark,
    y: YELLOW.dark,
    P: PINK.light,
    p: PINK.base,
    q: PINK.dark,
    w: WHITE,
    Y: YELLOW.light,
    v: VIOLET.base,
  },
  frames: [
    over(CACHE_BRICK, 'v.\n.v', 2, 2),
    over(over(CACHE_BRICK, CACHE_GLOW, 4, 3), 'v.\n.v', 14, 6),
  ],
});
