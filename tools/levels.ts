// Review page for the campaign: every layout as a flat thumbnail with its
// devices marked. Draws crudely on purpose; this is for judging shapes.
import { BRICKS, brickTypeOf } from '../src/content/bricks';
import { LEVELS, type DeviceDef, type LevelDef } from '../src/content/levels';
import {
  BRICK_COLS,
  BRICK_H,
  BRICK_TOP,
  BRICK_W,
  PADDLE_BASE_W,
  PADDLE_H,
  PADDLE_Y,
  WORLD_H,
  WORLD_W,
} from '../src/sim/types';

const SCALE = 2;
const ZONE_NAMES = ['Sunset Strip', 'Chrome Lagoon', 'Laser Bazaar', 'Midnight Mainframe'];
const ZONE_BG = ['#1c0a24', '#06181c', '#180a26', '#040c1a'];
const SPECIAL_MARK: Record<string, string> = { cell: 'P', bomb: 'B', prism: 'M', cache: 'K' };

function css(rgb: readonly [number, number, number], k = 1): string {
  const c = (v: number): number => Math.round(Math.min(1, v * k) * 255);
  return `rgb(${c(rgb[0])}, ${c(rgb[1])}, ${c(rgb[2])})`;
}

function drawBricks(ctx: CanvasRenderingContext2D, level: LevelDef): void {
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  level.rows.forEach((line, row) => {
    for (let col = 0; col < BRICK_COLS; col++) {
      const def = BRICKS[brickTypeOf(line[col] ?? '.')];
      if (!def) continue;
      const x = col * BRICK_W;
      const y = BRICK_TOP + row * BRICK_H;
      ctx.fillStyle = def.indestructible ? '#59596b' : css(def.dye, 0.8);
      ctx.fillRect(x + 0.5, y + 0.5, BRICK_W - 1, BRICK_H - 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(x + 0.5, y + 0.5, BRICK_W - 1, 1.5);
      const mark =
        SPECIAL_MARK[def.special] ?? (def.hp > 1 ? String(def.hp) : def.indestructible ? '#' : '');
      if (mark) {
        ctx.fillStyle = '#100818';
        ctx.fillText(mark, x + BRICK_W / 2, y + BRICK_H / 2 + 0.5);
      }
    }
  });
}

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number): void {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(dir) * 5, y + Math.sin(dir) * 5);
  ctx.lineTo(x + Math.cos(dir + 2.4) * 4, y + Math.sin(dir + 2.4) * 4);
  ctx.lineTo(x + Math.cos(dir - 2.4) * 4, y + Math.sin(dir - 2.4) * 4);
  ctx.closePath();
  ctx.fill();
}

function drawDevice(ctx: CanvasRenderingContext2D, d: DeviceDef): void {
  const pulsing = d.on !== undefined;
  const color = d.kind === 'vent' ? '#40e8ff' : d.kind === 'vortex' ? '#c070ff' : '#ffe050';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash(pulsing ? [3, 2] : []);
  if (d.kind === 'bumper') {
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius ?? 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.kind === 'vent') {
    const dir = d.dir ?? 0;
    const len = 12 + ((d.power ?? 120) / 220) * 28;
    const ex = d.x + Math.cos(dir) * len;
    const ey = d.y + Math.sin(dir) * len;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    arrowHead(ctx, ex, ey, dir);
    ctx.fillRect(d.x - 3, d.y - 3, 6, 6);
  } else {
    const r = d.radius ?? 36;
    const spin = d.spin ?? 1;
    ctx.beginPath();
    ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Canvas y points down, so increasing angle is clockwise on screen.
    for (let k = 0; k < 2; k++) {
      const a = k * Math.PI;
      arrowHead(ctx, d.x + Math.cos(a) * r, d.y + Math.sin(a) * r, a + (spin * Math.PI) / 2);
    }
    ctx.fillRect(d.x - 2, d.y - 2, 4, 4);
  }
  ctx.setLineDash([]);
}

function drawLevel(level: LevelDef): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W * SCALE;
  canvas.height = WORLD_H * SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = ZONE_BG[level.zone - 1] ?? '#100818';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // The lattice, faintly, so empty cells can be counted.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 0.5;
  for (let col = 1; col < BRICK_COLS; col++) {
    ctx.beginPath();
    ctx.moveTo(col * BRICK_W, BRICK_TOP);
    ctx.lineTo(col * BRICK_W, BRICK_TOP + 16 * BRICK_H);
    ctx.stroke();
  }
  for (let row = 0; row <= 16; row++) {
    ctx.beginPath();
    ctx.moveTo(0, BRICK_TOP + row * BRICK_H);
    ctx.lineTo(WORLD_W, BRICK_TOP + row * BRICK_H);
    ctx.stroke();
  }

  drawBricks(ctx, level);

  if (level.boss) {
    ctx.strokeStyle = '#ff4fa0';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(60, 64, 120, 60);
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff4fa0';
    ctx.font = '8px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(level.boss.toUpperCase(), 120, 94);
  }

  for (const d of level.devices ?? []) drawDevice(ctx, d);

  ctx.fillStyle = '#f8f8f8';
  ctx.fillRect((WORLD_W - PADDLE_BASE_W) / 2, PADDLE_Y - PADDLE_H / 2, PADDLE_BASE_W, PADDLE_H);
  return canvas;
}

function describe(level: LevelDef): string {
  let bricks = 0;
  let steel = 0;
  for (const line of level.rows)
    for (const ch of line) {
      const def = BRICKS[brickTypeOf(ch)];
      if (!def) continue;
      if (def.indestructible) steel++;
      else bricks++;
    }
  const rate = level.capsuleRate ?? 0.12;
  return `${bricks} bricks, ${steel} steel · speed ${level.ballSpeed} · caps ${rate} · ★★ ${level.starScore ?? '—'}`;
}

const root = document.getElementById('zones')!;
for (let zone = 1; zone <= 4; zone++) {
  const h = document.createElement('h2');
  h.textContent = `Zone ${zone} — ${ZONE_NAMES[zone - 1]}`;
  const wrap = document.createElement('div');
  wrap.className = 'zone';
  for (const level of LEVELS.filter((l) => l.zone === zone)) {
    const fig = document.createElement('figure');
    const cap = document.createElement('figcaption');
    cap.textContent = `${level.id} ${level.name}`;
    const sub = document.createElement('span');
    sub.textContent = describe(level);
    cap.append(sub);
    fig.append(drawLevel(level), cap);
    wrap.append(fig);
  }
  root.append(h, wrap);
}
