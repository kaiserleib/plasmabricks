// Paddle (two caps and a 1 px middle slice the renderer tiles) and the balls.
import { CHROME, CYAN, ORANGE, PINK, WHITE, YELLOW } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';

// Rows top to bottom: 2 px cyan nozzle strip, then the chrome body with a dark horizon
// line. The caps are pink neon bulbs. paddle_m must match the caps' inner column.
const PADDLE_PAL = {
  o: CHROME.outline,
  d: CHROME.dark,
  b: CHROME.base,
  l: CHROME.light,
  h: CHROME.hot,
  n: CYAN.dark,
  c: CYAN.base,
  C: CYAN.hot,
  q: PINK.outline,
  r: PINK.dark,
  p: PINK.base,
  P: PINK.light,
  w: WHITE,
};

defineSprite('paddle_l', {
  palette: PADDLE_PAL,
  frames: [
    `
    ..qqnc
    .qPPqC
    qPwPpo
    qPPpph
    qPpppl
    qppprd
    .qrrqb
    ..qqoo`,
  ],
});

defineSprite('paddle_m', {
  palette: PADDLE_PAL,
  frames: [
    `
    c
    C
    o
    h
    l
    d
    b
    o`,
  ],
});

defineSprite('paddle_r', {
  palette: PADDLE_PAL,
  frames: [
    `
    cnqq..
    CqPpq.
    oPwPpq
    hPPppq
    lPpprq
    dppprq
    bqrrq.
    ooqq..`,
  ],
});

// White-hot core, cyan rim, thin dark-teal outline so it reads on pink, cyan or white plasma.
defineSprite('ball', {
  palette: { o: CYAN.outline, d: CYAN.dark, c: CYAN.base, l: CYAN.light, w: WHITE },
  frames: [
    `
    ..ooo..
    .ocllo.
    oclwwco
    olwwwco
    olwwlco
    .occdo.
    ..ooo..`,
  ],
});

defineSprite('ball_fire', {
  palette: {
    o: ORANGE.outline,
    d: ORANGE.dark,
    r: ORANGE.base,
    y: YELLOW.base,
    Y: YELLOW.hot,
    p: PINK.base,
    w: WHITE,
  },
  frames: [
    `
    ..ooooo..
    .orrrrro.
    orryyyrro
    oryYwwyro
    oryYwwyro
    oryyYyyro
    orryyyrpo
    .odrrppo.
    ..ooooo..`,
    `
    ..ooooo..
    .opprrro.
    oprryyrro
    oryywYyro
    oryYwwyro
    orryYwyro
    odryyyrro
    .oddrrro.
    ..ooooo..`,
  ],
});
