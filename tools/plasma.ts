// Dev page for the plasma renderer and the zone backgrounds. The dye comes from a
// throwaway fake (analytic vortices + semi-Lagrangian advection), not the real solver.
import { THEME_IDS, drawBackground, type ThemeId } from '../src/backgrounds';
import { CanvasRenderer } from '../src/gfx/canvasRenderer';
import { drawPlasma, getPlasmaQuality, setPlasmaQuality } from '../src/gfx/plasma';
import {
  BRICK_H,
  BRICK_TOP,
  BRICK_W,
  CELL,
  GRID_H,
  GRID_W,
  PADDLE_Y,
  WORLD_H,
  WORLD_W,
  type Fluid,
} from '../src/sim/types';

const params = new URLSearchParams(location.search);
const LOGICAL_H = Math.min(520, Math.max(400, Number(params.get('h')) || 480));
const OFFSET_Y = Math.floor((LOGICAL_H - WORLD_H) / 2);

const N = GRID_W * GRID_H;

function createFakeFluid(): Fluid & { stepFake(dt: number, t: number): void } {
  const u = new Float32Array(N);
  const v = new Float32Array(N);
  const r = new Float32Array(N);
  const g = new Float32Array(N);
  const b = new Float32Array(N);
  const r0 = new Float32Array(N);
  const g0 = new Float32Array(N);
  const b0 = new Float32Array(N);
  const solid = new Uint8Array(N);

  function splat(x: number, y: number, cr: number, cg: number, cb: number, radius: number): void {
    const gx0 = Math.max(0, Math.floor((x - radius * 2) / CELL));
    const gx1 = Math.min(GRID_W - 1, Math.ceil((x + radius * 2) / CELL));
    const gy0 = Math.max(0, Math.floor((y - radius * 2) / CELL));
    const gy1 = Math.min(GRID_H - 1, Math.ceil((y + radius * 2) / CELL));
    for (let gy = gy0; gy <= gy1; gy++) {
      for (let gx = gx0; gx <= gx1; gx++) {
        const dx = (gx + 0.5) * CELL - x;
        const dy = (gy + 0.5) * CELL - y;
        const k = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
        const i = gx + gy * GRID_W;
        r[i] = (r[i] as number) + cr * k;
        g[i] = (g[i] as number) + cg * k;
        b[i] = (b[i] as number) + cb * k;
      }
    }
  }

  function sample(a: Float32Array, x: number, y: number): number {
    const fx = Math.min(GRID_W - 1.001, Math.max(0, x / CELL - 0.5));
    const fy = Math.min(GRID_H - 1.001, Math.max(0, y / CELL - 0.5));
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const i = x0 + y0 * GRID_W;
    const top = (a[i] as number) * (1 - tx) + (a[i + 1] as number) * tx;
    const bot = (a[i + GRID_W] as number) * (1 - tx) + (a[i + GRID_W + 1] as number) * tx;
    return top * (1 - ty) + bot * ty;
  }

  const fluid = {
    w: GRID_W,
    h: GRID_H,
    cell: CELL,
    u,
    v,
    r,
    g,
    b,
    solid,
    addForce() {},
    addDye: splat,
    sampleU: (x: number, y: number) => sample(u, x, y),
    sampleV: (x: number, y: number) => sample(v, x, y),
    setSolidRect(x: number, y: number, w: number, h: number, s: boolean) {
      for (let gy = Math.floor(y / CELL); gy < Math.ceil((y + h) / CELL); gy++)
        for (let gx = Math.floor(x / CELL); gx < Math.ceil((x + w) / CELL); gx++)
          if (gx >= 0 && gy >= 0 && gx < GRID_W && gy < GRID_H) solid[gx + gy * GRID_W] = s ? 1 : 0;
    },
    clear() {
      for (const a of [u, v, r, g, b]) a.fill(0);
    },
    clearSolids() {
      solid.fill(0);
    },
    step() {},
    stepFake(dt: number, t: number) {
      // Velocity: a handful of wandering vortices plus the paddle jet.
      const jetX = WORLD_W / 2 + Math.sin(t * 0.7) * 80;
      for (let gy = 0; gy < GRID_H; gy++) {
        for (let gx = 0; gx < GRID_W; gx++) {
          const x = (gx + 0.5) * CELL;
          const y = (gy + 0.5) * CELL;
          let ux = 0;
          let vy = 0;
          for (let k = 0; k < 5; k++) {
            const cx = 120 + Math.sin(t * (0.21 + k * 0.07) + k * 1.9) * 95;
            const cy = 190 + Math.cos(t * (0.17 + k * 0.05) + k * 2.6) * 150;
            const dx = x - cx;
            const dy = y - cy;
            const rad = 38 + k * 9;
            const s = (k & 1 ? -1 : 1) * 3.4 * Math.exp(-(dx * dx + dy * dy) / (rad * rad));
            ux += -dy * s;
            vy += dx * s;
          }
          const jx = x - jetX;
          const jy = Math.max(0, PADDLE_Y - y);
          vy -= 230 * Math.exp(-(jx * jx) / 500 - jy / 140) * (y < PADDLE_Y ? 1 : 0);
          const i = gx + gy * GRID_W;
          u[i] = solid[i] ? 0 : ux;
          v[i] = solid[i] ? 0 : vy;
        }
      }
      // Emitters: the paddle nozzle cycles hues; two vents feed from the sides.
      const hue = t * 0.35;
      splat(
        jetX,
        PADDLE_Y - 8,
        dt * 4.5 * (0.55 + 0.45 * Math.sin(hue)),
        dt * 4.5 * (0.25 + 0.25 * Math.sin(hue + 2.1)),
        dt * 4.5 * (0.6 + 0.4 * Math.sin(hue + 4.2)),
        9,
      );
      splat(16, 250 + Math.sin(t * 0.9) * 30, dt * 0.6, dt * 3.2, dt * 4, 10);
      splat(224, 150 + Math.cos(t * 0.8) * 30, dt * 5, dt * 1.6, dt * 0.3, 10);
      splat(120 + Math.sin(t * 0.5) * 60, 40, dt * 2.4, dt * 0.4, dt * 5, 9);

      r0.set(r);
      g0.set(g);
      b0.set(b);
      const keep = Math.pow(0.62, dt);
      for (let gy = 0; gy < GRID_H; gy++) {
        for (let gx = 0; gx < GRID_W; gx++) {
          const i = gx + gy * GRID_W;
          if (solid[i]) {
            r[i] = g[i] = b[i] = 0;
            continue;
          }
          const x = (gx + 0.5) * CELL - (u[i] as number) * dt;
          const y = (gy + 0.5) * CELL - (v[i] as number) * dt;
          r[i] = sample(r0, x, y) * keep;
          g[i] = sample(g0, x, y) * keep;
          b[i] = sample(b0, x, y) * keep;
        }
      }
    },
  };
  return fluid;
}

const canvas = document.getElementById('view') as HTMLCanvasElement;
canvas.width = WORLD_W;
canvas.height = LOGICAL_H;
const zoom = Number(params.get('zoom')) || 2;
canvas.style.width = `${WORLD_W * zoom}px`;
canvas.style.height = `${LOGICAL_H * zoom}px`;
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('no 2d context');
const renderer = new CanvasRenderer(ctx);
renderer.offsetY = OFFSET_Y;

const fluid = createFakeFluid();

const state = {
  theme: (THEME_IDS as readonly string[]).includes(params.get('theme') ?? '')
    ? (params.get('theme') as ThemeId)
    : ('zone1' as ThemeId),
  plasma: params.get('plasma') !== '0',
  bricks: params.get('bricks') === '1',
  paused: false,
  t: 0,
};
if (params.get('q') === 'low') setPlasmaQuality('low');

const BRICK_COLORS = ['#f828a0', '#f86810', '#f8c808', '#38f8b0', '#28e0e0', '#9848f8'];
const BRICK_ROWS_SHOWN = 6;

function applyBricks(): void {
  fluid.clearSolids();
  if (!state.bricks) return;
  for (let row = 0; row < BRICK_ROWS_SHOWN; row++)
    for (let col = 1; col < 11; col++)
      if ((col + row) % 5 !== 0)
        fluid.setSolidRect(col * BRICK_W, BRICK_TOP + (row + 2) * BRICK_H, BRICK_W, BRICK_H, true);
}

function drawBricks(): void {
  if (!state.bricks) return;
  for (let row = 0; row < BRICK_ROWS_SHOWN; row++)
    for (let col = 1; col < 11; col++)
      if ((col + row) % 5 !== 0)
        renderer.rect(
          col * BRICK_W,
          BRICK_TOP + (row + 2) * BRICK_H,
          BRICK_W - 1,
          BRICK_H - 1,
          BRICK_COLORS[row % BRICK_COLORS.length] as string,
        );
}

const toolbar = document.getElementById('toolbar') as HTMLElement;
const stats = document.getElementById('stats') as HTMLElement;

function button(label: string, isActive: () => boolean, onClick: () => void): void {
  const b = document.createElement('button');
  b.textContent = label;
  const sync = () => b.classList.toggle('active', isActive());
  b.addEventListener('click', () => {
    onClick();
    for (const fn of syncs) fn();
  });
  syncs.push(sync);
  sync();
  toolbar.append(b);
}
const syncs: (() => void)[] = [];

for (const id of THEME_IDS)
  button(
    id,
    () => state.theme === id,
    () => (state.theme = id),
  );
toolbar.append(document.createElement('br'));
button(
  'bloom (high quality)',
  () => getPlasmaQuality() === 'high',
  () => setPlasmaQuality(getPlasmaQuality() === 'high' ? 'low' : 'high'),
);
button(
  'plasma',
  () => state.plasma,
  () => (state.plasma = !state.plasma),
);
button(
  'bricks',
  () => state.bricks,
  () => {
    state.bricks = !state.bricks;
    applyBricks();
  },
);
button(
  'pause',
  () => state.paused,
  () => (state.paused = !state.paused),
);
applyBricks();

// `?warm=12` pre-runs the fake so a screenshot shows a developed field.
const warm = Number(params.get('warm')) || 0;
for (let i = 0; i < warm * 60; i++) {
  state.t += 1 / 60;
  fluid.stepFake(1 / 60, state.t);
}

let last = performance.now();
let plasmaMs = 0;
let bgMs = 0;
let frames = 0;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.paused) {
    state.t += dt;
    fluid.stepFake(dt, state.t);
  }
  const t0 = performance.now();
  drawBackground(renderer, state.theme, state.t);
  const t1 = performance.now();
  if (state.plasma) drawPlasma(renderer, fluid);
  const t2 = performance.now();
  drawBricks();
  renderer.rect(WORLD_W / 2 + Math.sin(state.t * 0.7) * 80 - 18, PADDLE_Y - 3, 36, 6, '#98a8c8');

  bgMs += t1 - t0;
  plasmaMs += t2 - t1;
  if (++frames === 30) {
    stats.textContent = `background ${(bgMs / 30).toFixed(2)} ms · plasma ${(plasmaMs / 30).toFixed(2)} ms (${getPlasmaQuality()})`;
    frames = 0;
    bgMs = 0;
    plasmaMs = 0;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
