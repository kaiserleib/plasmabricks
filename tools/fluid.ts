// Dev page for the plasma solver: drag to stir, toggle obstacles and arrows.
// Draws crudely on purpose; the in-game renderer is src/gfx/plasma (T03).
import { FLUID, type FluidTuning } from '../src/content/fluid';
import { createFluid } from '../src/sim/fluid';
import {
  BRICK_COLS,
  BRICK_H,
  BRICK_TOP,
  BRICK_W,
  PADDLE_Y,
  WORLD_H,
  WORLD_W,
} from '../src/sim/types';

const SCALE = 3;
const DT = 1 / 60;

const tuning: FluidTuning = { ...FLUID };
const fluid = createFluid(tuning);
const { w: GW, h: GH, cell: CELL } = fluid;

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const dyeCanvas = document.createElement('canvas');
dyeCanvas.width = GW;
dyeCanvas.height = GH;
const dyeCtx = dyeCanvas.getContext('2d')!;
const dyeImage = dyeCtx.createImageData(GW, GH);

let showArrows = false;
let showBricks = false;
let demoJet = false;
let paused = false;
let frame = 0;

/** A level-like layout: brick rows with gaps, a steel shelf with one slot, two pillars. */
const LAYOUT = [
  'aaaa..bbbbbb',
  'aaaa..bbbbbb',
  '............',
  'cc.cc.cc.cc.',
  '............',
  '#####.######',
  '............',
  '...dd..dd...',
  '............',
  '............',
  '..#......#..',
  '..#......#..',
  '..#......#..',
];

function setBricks(on: boolean): void {
  fluid.clearSolids();
  if (!on) return;
  LAYOUT.forEach((line, row) => {
    for (let col = 0; col < BRICK_COLS; col++) {
      if (line[col] !== '.') {
        fluid.setSolidRect(col * BRICK_W, BRICK_TOP + row * BRICK_H, BRICK_W, BRICK_H, true);
      }
    }
  });
}

function toggle(id: string, fn: (on: boolean) => void, initial = false): void {
  const el = document.getElementById(id) as HTMLButtonElement;
  let on = initial;
  const apply = (): void => {
    el.classList.toggle('active', on);
    fn(on);
  };
  el.addEventListener('click', () => {
    on = !on;
    apply();
  });
  apply();
}

toggle('bricks', (on) => {
  showBricks = on;
  setBricks(on);
});
toggle('arrows', (on) => (showArrows = on));
toggle('jet', (on) => (demoJet = on), true);
toggle('pause', (on) => (paused = on));
document.getElementById('clear')!.addEventListener('click', () => fluid.clear());

function slider(key: keyof FluidTuning, min: number, max: number, step: number): void {
  const row = document.createElement('label');
  const name = document.createElement('span');
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(tuning[key]);
  const show = (): void => {
    name.textContent = `${key} ${tuning[key]}`;
  };
  input.addEventListener('input', () => {
    tuning[key] = Number(input.value);
    show();
  });
  show();
  row.append(name, input);
  document.getElementById('sliders')!.append(row);
}
slider('vorticity', 0, 12, 0.5);
slider('sharpen', 0, 1, 0.1);
slider('iterations', 1, 40, 1);
slider('velocityDamping', 0, 3, 0.1);
slider('dyeFade', 0, 3, 0.05);

// --- pointer: drag pushes the fluid with the pointer's own velocity ---

let dragging = false;
let lastX = 0;
let lastY = 0;
let hue = 0;

function toField(e: PointerEvent): [number, number] {
  const rect = canvas.getBoundingClientRect();
  return [
    ((e.clientX - rect.left) / rect.width) * WORLD_W,
    ((e.clientY - rect.top) / rect.height) * WORLD_H,
  ];
}

/** Neon-ish colour wheel: full saturation, so the three dye channels stay distinct. */
function hueToRgb(deg: number): [number, number, number] {
  const f = (n: number): number => {
    const k = (n + deg / 60) % 6;
    return 1 - Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
  [lastX, lastY] = toField(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const [x, y] = toField(e);
  // Pointer events arrive about once per frame, so the move over DT is its speed.
  const fx = ((x - lastX) / DT) * 0.5;
  const fy = ((y - lastY) / DT) * 0.5;
  fluid.addForce(x, y, fx, fy, 14);
  hue = (hue + 2) % 360;
  const [r, g, b] = hueToRgb(hue);
  fluid.addDye(x, y, r * 0.6, g * 0.6, b * 0.6, 12);
  lastX = x;
  lastY = y;
});
const stop = (): void => {
  dragging = false;
};
canvas.addEventListener('pointerup', stop);
canvas.addEventListener('pointercancel', stop);

/** Stands in for the paddle: a nozzle sweeping left and right, blowing upward. */
function runDemoJet(): void {
  const px = WORLD_W / 2 + Math.sin(frame * 0.011) * 90;
  const lean = Math.cos(frame * 0.011) * 60;
  for (let dx = -15; dx <= 15; dx += 6) {
    fluid.addForce(px + dx, PADDLE_Y - 6, lean * DT * 20, -9000 * DT, 10);
  }
  const [r, g, b] = hueToRgb(190 + Math.sin(frame * 0.004) * 130);
  fluid.addDye(px, PADDLE_Y - 8, r * 0.4, g * 0.4, b * 0.4, 14);
}

// --- drawing ---

function draw(): void {
  const data = dyeImage.data;
  const { r, g, b, u, v, solid } = fluid;
  for (let i = 0, o = 0; i < r.length; i++, o += 4) {
    // Soft knee so overshoot blooms toward white instead of clipping flat.
    data[o] = 255 * (1 - Math.exp(-1.6 * r[i]!));
    data[o + 1] = 255 * (1 - Math.exp(-1.6 * g[i]!));
    data[o + 2] = 255 * (1 - Math.exp(-1.6 * b[i]!));
    data[o + 3] = 255;
  }
  dyeCtx.putImageData(dyeImage, 0, 0);
  ctx.fillStyle = '#08040f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(dyeCanvas, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';

  const cs = CELL * SCALE;
  ctx.fillStyle = '#39306a';
  ctx.strokeStyle = '#8c7cf0';
  ctx.lineWidth = 1;
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      if (solid[gx + gy * GW]) ctx.fillRect(gx * cs, gy * cs, cs, cs);
    }
  }
  if (showBricks) {
    LAYOUT.forEach((line, row) => {
      for (let col = 0; col < BRICK_COLS; col++) {
        if (line[col] !== '.') {
          ctx.strokeRect(
            col * BRICK_W * SCALE + 0.5,
            (BRICK_TOP + row * BRICK_H) * SCALE + 0.5,
            BRICK_W * SCALE - 1,
            BRICK_H * SCALE - 1,
          );
        }
      }
    });
  }

  if (showArrows) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    for (let gy = 0; gy < GH; gy += 2) {
      for (let gx = 0; gx < GW; gx += 2) {
        const i = gx + gy * GW;
        if (solid[i]) continue;
        const x = (gx + 0.5) * cs;
        const y = (gy + 0.5) * cs;
        // 0.1 s of travel, capped at two cells so fast jets stay readable.
        let ax = u[i]! * 0.1 * SCALE;
        let ay = v[i]! * 0.1 * SCALE;
        const len = Math.hypot(ax, ay);
        if (len < 0.75) continue;
        if (len > cs * 2) {
          ax *= (cs * 2) / len;
          ay *= (cs * 2) / len;
        }
        ctx.moveTo(x, y);
        ctx.lineTo(x + ax, y + ay);
        ctx.rect(x - 1, y - 1, 2, 2);
      }
    }
    ctx.stroke();
  }
}

const stats = document.getElementById('stats')!;
let stepMs = 0;

function tick(): void {
  if (!paused) {
    if (demoJet) runDemoJet();
    const t0 = performance.now();
    fluid.step(DT);
    stepMs += (performance.now() - t0 - stepMs) * 0.05;
    frame++;
  }
  draw();
  if (frame % 15 === 0) {
    let top = 0;
    for (let i = 0; i < fluid.u.length; i++) {
      top = Math.max(top, Math.hypot(fluid.u[i]!, fluid.v[i]!));
    }
    stats.textContent =
      `step        ${stepMs.toFixed(2)} ms\n` +
      `top speed   ${top.toFixed(0)} px/s\n` +
      `divergence  ${fluid.maxDivergence().toFixed(2)} px/s`;
  }
  requestAnimationFrame(tick);
}

Object.assign(window, { fluid, tuning });
requestAnimationFrame(tick);
