import { BRICK_FX, BRICKS } from '../../content/bricks';
import type { GameEvents } from '../../engine/events';
import type { Renderer, SpriteOpts } from '../../gfx/renderer';
import { hasSprite } from '../../gfx/sprite';
import { brickCenterX, brickCenterY, brickLeft, brickTop, damageBrick } from '../../sim/bricks';
import { spawnBall } from '../../sim/spawn';
import { BRICK_COLS, BRICK_H, BRICK_ROWS, BRICK_W } from '../../sim/types';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

const CELLS = BRICK_COLS * BRICK_ROWS;
const DIAG = Math.SQRT1_2;
/** Unit vectors for the eight ring directions. */
const RING_X = [1, DIAG, 0, -DIAG, -1, -DIAG, 0, DIAG];
const RING_Y = [0, DIAG, 1, DIAG, 0, -DIAG, -1, -DIAG];

interface BricksState {
  /** Animation clock, seconds. Driven by the system so hitstop and pause freeze it. */
  animT: number;
  /** Lit bomb fuses. A destroyed bomb is already gone from the grid, so this is its only trace. */
  fuseCol: Uint8Array;
  fuseRow: Uint8Array;
  fuseT: Float32Array;
  fuses: number;
}

const states = new WeakMap<World, BricksState>();

function stateOf(w: World): BricksState {
  let s = states.get(w);
  if (!s) {
    s = {
      animT: 0,
      fuseCol: new Uint8Array(CELLS),
      fuseRow: new Uint8Array(CELLS),
      fuseT: new Float32Array(CELLS),
      fuses: 0,
    };
    states.set(w, s);
  }
  return s;
}

/** Bomb fuses still burning (tests and debug overlays). */
export function litFuses(w: World): number {
  return stateOf(w).fuses;
}

/** Eight outward pushes on a ring. Pushes that land inside a brick are dropped by the fluid. */
function radialForce(
  w: World,
  x: number,
  y: number,
  ring: number,
  force: number,
  radius: number,
): void {
  for (let i = 0; i < 8; i++) {
    const dx = RING_X[i] as number;
    const dy = RING_Y[i] as number;
    w.fluid.addForce(x + dx * ring, y + dy * ring, dx * force, dy * force, radius);
  }
}

function cellBurst(w: World, x: number, y: number, dye: readonly [number, number, number]): void {
  const k = BRICK_FX.cellDye;
  radialForce(w, x, y, BRICK_FX.cellRing, BRICK_FX.cellForce, BRICK_FX.cellForceRadius);
  w.fluid.addDye(x, y, dye[0] * k, dye[1] * k, dye[2] * k, BRICK_FX.cellDyeRadius);
  w.events.emit('sfx', { id: 'cell_burst', x });
  w.events.emit('shake', { mag: BRICK_FX.cellShake, dur: BRICK_FX.cellShakeDur });
}

function lightFuse(s: BricksState, col: number, row: number): void {
  if (s.fuses >= CELLS) return;
  s.fuseCol[s.fuses] = col;
  s.fuseRow[s.fuses] = row;
  s.fuseT[s.fuses] = BRICK_FX.bombFuse;
  s.fuses++;
}

function detonate(w: World, col: number, row: number): void {
  // Neighbours first: breaking them frees their cells, so the blast has room to move.
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dc !== 0 || dr !== 0) damageBrick(w, col + dc, row + dr, BRICK_FX.bombDamage, 'bomb');
    }
  }
  const x = brickCenterX(col);
  const y = brickCenterY(row);
  const dye = BRICK_FX.bombDye;
  radialForce(w, x, y, BRICK_FX.bombRing, BRICK_FX.bombForce, BRICK_FX.bombForceRadius);
  w.fluid.addDye(x, y, dye[0], dye[1], dye[2], BRICK_FX.bombDyeRadius);
  w.events.emit('sfx', { id: 'bomb', x });
  w.events.emit('shake', { mag: BRICK_FX.bombShake, dur: BRICK_FX.bombShakeDur });
  w.events.emit('hitstop', { dur: BRICK_FX.bombHitstop });
}

function splitBall(w: World, e: GameEvents['brickDestroyed']): void {
  const ball = e.ball;
  if (!ball || !ball.active) return;
  let speed = Math.hypot(ball.vx, ball.vy);
  let vx = -ball.vx;
  let up = ball.vy <= 0;
  if (speed < 1) {
    // A ball with no velocity of its own (stuck or scripted): send the new one up.
    speed = w.level?.ballSpeed ?? 150;
    vx = 0;
    up = true;
  }
  // A near-vertical ball mirrors onto itself; lean the new one aside so the two part.
  const min = BRICK_FX.prismMinSpread * speed;
  if (Math.abs(vx) < min) vx = (vx !== 0 ? Math.sign(vx) : w.rng.next() < 0.5 ? -1 : 1) * min;
  const vy = Math.sqrt(speed * speed - vx * vx);
  if (!spawnBall(w, e.x, e.y, vx, up ? -vy : vy)) return;
  w.events.emit('sfx', { id: 'prism', x: e.x });
}

function onDestroyed(w: World, s: BricksState, e: GameEvents['brickDestroyed']): void {
  const def = BRICKS[e.type];
  if (!def) return;
  const f = w.fluid;
  const dye = def.dye;
  const k = BRICK_FX.puffDye;
  // Its own cells were freed just before this event, so the puff starts inside them.
  f.addDye(e.x, e.y, dye[0] * k, dye[1] * k, dye[2] * k, BRICK_FX.puffDyeRadius);
  // One push, not a ring: this small, a radial shove is all compression and the
  // solver cancels it. Along the ball's path when there is one; otherwise a
  // direction fixed by the cell, so chain blasts scatter without using the rng.
  let dx: number;
  let dy: number;
  const ball = e.ball;
  const speed = ball ? Math.hypot(ball.vx, ball.vy) : 0;
  if (ball && speed > 1) {
    dx = ball.vx / speed;
    dy = ball.vy / speed;
  } else {
    const a = e.col * 2.4 + e.row * 1.7;
    dx = Math.cos(a);
    dy = Math.sin(a);
  }
  const p = BRICK_FX.puffForce;
  f.addForce(e.x, e.y, dx * p, dy * p, BRICK_FX.puffForceRadius);

  switch (def.special) {
    case 'cell':
      cellBurst(w, e.x, e.y, dye);
      break;
    case 'bomb':
      lightFuse(s, e.col, e.row);
      break;
    case 'prism':
      splitBall(w, e);
      break;
    default:
      // 'cache' drops its capsule in the capsules module.
      break;
  }
}

function update(w: World, dt: number): void {
  const s = stateOf(w);
  s.animT += dt;

  const flash = w.bricks.flash;
  for (let i = 0; i < CELLS; i++) {
    const t = flash[i] as number;
    if (t > 0) flash[i] = t > dt ? t - dt : 0;
  }

  // A blast that breaks another bomb lights a fuse past `lit`; it starts burning next tick.
  const lit = s.fuses;
  if (lit === 0) return;
  for (let i = 0; i < lit; i++) {
    const t = (s.fuseT[i] as number) - dt;
    s.fuseT[i] = t;
    if (t <= 0) detonate(w, s.fuseCol[i] as number, s.fuseRow[i] as number);
  }
  let keep = 0;
  for (let i = 0; i < s.fuses; i++) {
    if (i < lit && (s.fuseT[i] as number) <= 0) continue;
    s.fuseCol[keep] = s.fuseCol[i] as number;
    s.fuseRow[keep] = s.fuseRow[i] as number;
    s.fuseT[keep] = s.fuseT[i] as number;
    keep++;
  }
  s.fuses = keep;
}

// Per-type draw tables, so the layer only reads arrays.
const SPRITE_ID = BRICKS.map((d) => d?.sprite ?? '');
const MAX_HP = BRICKS.map((d) => d?.hp ?? 0);
const ANIMATED = BRICKS.map((d) => d !== null && d.special !== 'none');
const FALLBACK_COLOR = BRICKS.map((d) => {
  if (!d) return '#000';
  const c = d.dye.map((v) => Math.round(Math.min(1, v) * 255));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
});
const FLASH_COLOR = '#f8f8f8';
const spriteReady: boolean[] = BRICKS.map(() => false);
const spriteOpts: SpriteOpts = { frame: 0, flash: false };

function draw(w: World, r: Renderer): void {
  const g = w.bricks;
  const tick = stateOf(w).animT * BRICK_FX.animFps;
  // Sprites can be defined late (or never, on a bare tools page), so ask once per frame.
  for (let t = 1; t < SPRITE_ID.length; t++) spriteReady[t] = hasSprite(SPRITE_ID[t] as string);

  for (let row = 0; row < BRICK_ROWS; row++) {
    for (let col = 0; col < BRICK_COLS; col++) {
      const i = col + row * BRICK_COLS;
      const type = g.type[i] as number;
      if (type === 0) continue;
      const flash = (g.flash[i] as number) > 0;
      if (!spriteReady[type]) {
        const color = flash ? FLASH_COLOR : (FALLBACK_COLOR[type] as string);
        r.rect(brickLeft(col), brickTop(row), BRICK_W - 1, BRICK_H - 1, color);
        continue;
      }
      // Damage states for multi-hp bricks; a per-cell phase keeps neighbours out of step.
      spriteOpts.frame = ANIMATED[type]
        ? Math.floor(tick + col * 1.37 + row * 2.11)
        : (MAX_HP[type] as number) - (g.hp[i] as number);
      spriteOpts.flash = flash;
      r.sprite(SPRITE_ID[type] as string, brickCenterX(col), brickCenterY(row), spriteOpts);
    }
  }
}

export const bricksModule: GameModule = {
  name: 'bricks',
  init(w) {
    const s = stateOf(w);
    w.events.on('brickHit', (e) => {
      w.events.emit('sfx', { id: e.hpLeft === -1 ? 'steel_hit' : 'brick_hit', x: e.x });
    });
    w.events.on('brickDestroyed', (e) => onDestroyed(w, s, e));
    // A fuse from the last level must not go off in the new one.
    w.events.on('levelStarted', () => {
      s.fuses = 0;
    });
  },
  systems: [{ name: 'bricks', update }],
  layers: [{ name: 'bricks', z: 30, draw }],
};
