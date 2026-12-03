// HUD and menu icons.
import { CHROME, CYAN, PINK, VOID, WHITE, YELLOW } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { rampPal } from './grid';

defineSprite('icon_life', {
  palette: rampPal(PINK, WHITE),
  frames: [
    `
    .oo.oo.
    olhobbo
    ohlbbbo
    obbbbdo
    .obbdo.
    ..odo..
    ...o...`,
  ],
});

// A plasma bolt, for the energy meter.
defineSprite('icon_energy', {
  palette: rampPal(CYAN, WHITE),
  frames: [
    `
    ...oooo
    ..ohlo.
    .ohlo..
    ohlbooo
    owhlbbo
    ooohbo.
    ..ohbo.
    .olbo..
    .ooo...`,
  ],
});

defineSprite('icon_pause', {
  palette: rampPal(CHROME, WHITE),
  frames: [
    `
    .ooo.ooo.
    owhlowhlo
    ohlbohlbo
    ohlbohlbo
    ohlbohlbo
    ohlbohlbo
    ohlbohlbo
    olbdolbdo
    .ooo.ooo.`,
  ],
});

const STAR = `
    ....o....
    ...oho...
    ...olo...
    oooolbooo
    ohllbbbdo
    .olbbbdo.
    .olbbbdo.
    olbdodbdo
    ooo...ooo`;

defineSprite('icon_star', { palette: rampPal(YELLOW, WHITE), frames: [STAR] });

// Same silhouette, unlit: an empty socket on the level-select screen.
defineSprite('icon_star_empty', {
  palette: {
    o: VOID.grid,
    h: VOID.indigo,
    l: VOID.indigo,
    b: VOID.void,
    d: VOID.void,
  },
  frames: [STAR],
});

defineSprite('icon_lock', {
  palette: { ...rampPal(CHROME, WHITE), k: CHROME.outline, y: YELLOW.base },
  frames: [
    `
    ..ooo..
    .ohhlo.
    ohoooho
    olo.olo
    ooooooo
    ohlllbo
    olbkbdo
    olbkbdo
    ooooooo`,
  ],
});
