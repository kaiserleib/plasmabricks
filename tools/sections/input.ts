import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { createStick, drawStick, stickDown, stickMove } from '../../src/input/stick';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const BG = '#0d0221';
const W = 72;
const H = 84;
const R = 22;

const POSES: readonly { name: string; dx: number; dy: number }[] = [
  { name: 'rest', dx: 0, dy: 0 },
  { name: 'right', dx: 18, dy: 0 },
  { name: 'jet', dx: 0, dy: -18 },
  { name: 'intake', dx: 0, dy: 18 },
  { name: 'left + jet', dx: -14, dy: -14 },
];

registerGallerySection('Input stick', (root, g) => {
  const grid = el('div', { class: 'grid' });
  const draw = (name: string, opacity: number): ((dx: number, dy: number) => void) => {
    const { canvas, ctx } = pixelCanvas(W, H, g.zoom, BG);
    const r = new CanvasRenderer(ctx);
    const s = createStick();
    const label = el('h3', { text: name });
    grid.append(el('div', { class: 'card' }, label, canvas));
    return (dx, dy) => {
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, W, H);
      stickDown(s, 1, W / 2, 36, 0);
      stickMove(s, W / 2 + dx, 36 + dy, R);
      drawStick(r, s, R, opacity);
      r.text(`X ${s.moveX.toFixed(2)}`, 2, H - 18, { font: 'small' });
      r.text(`E ${s.emit.toFixed(2)}`, 2, H - 9, { font: 'small' });
    };
  };
  for (const p of POSES) draw(p.name, 1)(p.dx, p.dy);
  draw('default opacity 0.5', 0.5)(10, -12);
  const live = draw('sweep', 1);
  g.animate((_dt, t) => live(Math.cos(t * 1.7) * 20, Math.sin(t * 1.1) * 20));
  root.append(grid);
});
