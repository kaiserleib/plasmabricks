import { BRICKS, brickTypeOf } from '../../src/content/bricks';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { VOID } from '../../src/gfx/palette';
import { brickCenterX, brickCenterY } from '../../src/sim/bricks';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const W = 240;
const H = 200;

// One of everything, plus solid runs of each neon so the lattice gap can be judged.
const LAYOUT = [
  'aabbccddeeff',
  'abcdef223##.',
  '2.3.#.P.B.MK',
  'PPBBMMKK2233',
  '.a.b.c.d.e.f',
  'ffeeddccbbaa',
];

const CAPSULES = ['multiball', 'wide', 'overcharge', 'barrier', 'slow', 'fire', 'catch', 'life'];
const ICONS = ['life', 'energy', 'pause', 'star', 'star_empty', 'lock'];

type Backdrop = (ctx: CanvasRenderingContext2D, t: number) => void;

/** Stand-in for the plasma layer: hot pink to cyan across, dark at the top, white-hot blobs. */
const plasma: Backdrop = (ctx, t) => {
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#ff2a9d');
  g.addColorStop(0.5, '#9d4dff');
  g.addColorStop(1, '#2de2e6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const fade = ctx.createLinearGradient(0, 0, 0, H);
  fade.addColorStop(0, 'rgba(13,2,33,0.85)');
  fade.addColorStop(0.45, 'rgba(13,2,33,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const x = W * (0.2 + 0.3 * i) + Math.sin(t * 0.7 + i * 2) * 24;
    const y = H * 0.72 + Math.cos(t * 0.5 + i) * 30;
    const blob = ctx.createRadialGradient(x, y, 0, x, y, 46);
    blob.addColorStop(0, 'rgba(255,255,255,0.95)');
    blob.addColorStop(0.4, 'rgba(255,200,240,0.4)');
    blob.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = blob;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-over';
};

const dark: Backdrop = (ctx) => {
  ctx.fillStyle = VOID.void;
  ctx.fillRect(0, 0, W, H);
};

function drawScene(r: CanvasRenderer, t: number): void {
  const tick = Math.floor(t * 6);
  LAYOUT.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      const def = BRICKS[brickTypeOf(line[col] as string)];
      if (!def) continue;
      // Damage frames and animations both just cycle here; a per-cell offset keeps
      // neighbours out of step, as T10 will draw them.
      r.sprite(def.sprite, brickCenterX(col), brickCenterY(row) - 24, {
        frame: Math.floor((tick + col * 3 + row) / (def.hp > 1 ? 6 : 1)),
      });
    }
  });

  r.sprite('device_vent', 20, 100, { frame: tick });
  r.sprite('device_vent', 44, 100, { frame: tick, rot: -Math.PI / 2 });
  r.sprite('device_vent', 68, 100, { frame: tick, rot: Math.PI * 0.75 });
  r.sprite('device_vortex', 100, 100, { frame: tick });
  r.sprite('device_vortex', 124, 100, { frame: -tick });
  r.sprite('device_bumper', 152, 100, { frame: 0 });
  r.sprite('device_bumper', 172, 100, { frame: tick % 6 === 0 ? 1 : 0 });
  ICONS.forEach((id, i) => r.sprite(`icon_${id}`, 190 + (i % 3) * 14, 94 + Math.floor(i / 3) * 12));

  CAPSULES.forEach((id, i) => r.sprite(`capsule_${id}`, 18 + i * 29, 126, { frame: tick }));

  r.sprite('ball', 30, 150);
  r.sprite('ball', 96, 158);
  r.sprite('ball', 170, 146);
  r.sprite('ball', 222, 160);
  r.sprite('ball_fire', 60, 152, { frame: tick });
  r.sprite('ball_fire', 200, 150, { frame: tick });

  paddle(r, 70, 180, 36);
  paddle(r, 170, 180, 54);
}

/** Caps plus the tiled 1 px middle, the way T08 draws it. `w` is the full paddle width. */
function paddle(r: CanvasRenderer, cx: number, cy: number, w: number): void {
  const left = cx - w / 2;
  r.sprite('paddle_l', left + 3, cy);
  for (let x = 6; x < w - 6; x++) r.sprite('paddle_m', left + x, cy);
  r.sprite('paddle_r', left + w - 3, cy);
}

registerGallerySection(
  'Bricks on plasma',
  (root, g) => {
    root.append(
      el('p', {
        class: 'label',
        text: 'The whole kit over a stand-in plasma gradient (hot pink → cyan, white-hot blobs) and over the void, to judge contrast, the 1 px lattice gap and the glow.',
      }),
    );
    const grid = el('div', { class: 'grid' });
    for (const [name, backdrop] of [
      ['plasma', plasma],
      ['void', dark],
    ] as const) {
      const { canvas, ctx } = pixelCanvas(W, H, g.zoom);
      const r = new CanvasRenderer(ctx);
      g.animate((_dt, t) => {
        backdrop(ctx, t);
        drawScene(r, t);
      });
      grid.append(el('div', { class: 'card' }, el('h3', { text: name }), canvas));
    }
    root.append(grid);
  },
  20,
);
