// Devices: fixed machines that move the plasma. They sit under the bricks in z-order and
// should read as hardware (chrome housings) with one neon accent each.
import { CHROME, CYAN, MAGENTA, OBSIDIAN, PINK, VIOLET, WHITE, YELLOW } from '../gfx/palette';
import { defineSprite } from '../gfx/sprite';
import { over, paint } from './grid';

// ---------------------------------------------------------------------------
// Vent: a chrome duct open to the right with chevrons streaming out. Drawn pointing
// right (rot 0); the renderer picks one of 16 pre-baked rotations.

const VENT_HOUSING = `
  .oooooooooo.
  ohhhhhhhhCCo
  olKKKKKKKKKK
  olKKKKKKKKKK
  obKKKKKKKKKK
  obKKKKKKKKKK
  obKKKKKKKKKK
  obKKKKKKKKKK
  odKKKKKKKKKK
  odKKKKKKKKKK
  obbbbbbbdCCo
  .oooooooooo.
`;

function ventFrame(f: number): string {
  const flow = paint(10, 8, (x, y) => {
    const dy = y < 4 ? 3 - y : y - 4;
    const p = (((x + dy - f) % 4) + 4) % 4;
    return p === 0 ? 'c' : p === 3 ? 'n' : 'k';
  });
  return over(VENT_HOUSING, flow, 2, 2);
}

defineSprite('device_vent', {
  palette: {
    o: CHROME.outline,
    d: CHROME.dark,
    b: CHROME.base,
    l: CHROME.light,
    h: CHROME.hot,
    K: OBSIDIAN.dark,
    k: OBSIDIAN.dark,
    n: CYAN.dark,
    c: CYAN.base,
    C: CYAN.hot,
  },
  frames: [0, 1, 2, 3].map(ventFrame),
  rotations: 16,
});

// ---------------------------------------------------------------------------
// Vortex: a two-armed spiral. A quarter turn of arm phase per frame loops in four frames;
// play the frames backwards for the other spin direction.

function vortexFrame(f: number): string {
  return paint(16, 16, (x, y) => {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const r = Math.hypot(dx, dy);
    if (r > 7.9) return '.';
    if (r > 6.9) return 'o';
    if (r < 1.2) return 'w';
    if (r < 2.2) return 'h';
    const s = Math.sin(2 * Math.atan2(dy, dx) - r * 0.75 - (f * Math.PI) / 2);
    if (s > 0.6) return r < 4.2 ? 'h' : 'l';
    if (s > 0) return 'b';
    return s > -0.6 ? 'd' : 'k';
  });
}

defineSprite('device_vortex', {
  palette: {
    o: VIOLET.outline,
    k: OBSIDIAN.dark,
    d: VIOLET.dark,
    b: MAGENTA.base,
    l: MAGENTA.light,
    h: MAGENTA.hot,
    w: WHITE,
  },
  frames: [0, 1, 2, 3].map(vortexFrame),
});

// ---------------------------------------------------------------------------
// Bumper: a chrome ring around a pink dome. Frame 1 is the hit flash: ring and dome go hot.

function bumperFrame(lit: boolean): string {
  return paint(14, 14, (x, y) => {
    const dx = x - 6.5;
    const dy = y - 6.5;
    const r = Math.hypot(dx, dy);
    if (r > 7.1) return '.';
    if (r > 6.0) return 'o';
    // +1 at the top-left, -1 at the bottom-right.
    const lightDir = r > 0 ? (-dx - dy) / (r * Math.SQRT2) : 0;
    if (r > 4.0) {
      if (lit) return lightDir > -0.3 ? 'w' : 'y';
      return lightDir > 0.5 ? 'h' : lightDir > -0.2 ? 'l' : lightDir > -0.7 ? 'b' : 'd';
    }
    if (r > 3.0) return lit ? 'y' : 'q';
    if (lit) return r < 2.2 ? 'w' : 'P';
    if (dx < 0 && dy < 0 && r > 0.8 && r < 1.8) return 'w';
    return lightDir > 0.2 ? 'P' : lightDir > -0.6 ? 'p' : 'r';
  });
}

defineSprite('device_bumper', {
  palette: {
    o: CHROME.outline,
    d: CHROME.dark,
    b: CHROME.base,
    l: CHROME.light,
    h: CHROME.hot,
    q: PINK.outline,
    r: PINK.dark,
    p: PINK.base,
    P: PINK.light,
    y: YELLOW.light,
    w: WHITE,
  },
  frames: [bumperFrame(false), bumperFrame(true)],
});
