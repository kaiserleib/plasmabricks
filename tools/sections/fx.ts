import { BRICKS } from '../../src/content/bricks';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { Fx } from '../../src/gfx/fx';
import { VOID } from '../../src/gfx/palette';
import { brickCenterX, brickCenterY } from '../../src/sim/bricks';
import { WORLD_H, WORLD_W, type Ball, type CapsuleKind } from '../../src/sim/types';
import { createWorld, type World } from '../../src/sim/world';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const DT = 1 / 60;
const KINDS: readonly CapsuleKind[] = [
  'multiball',
  'wide',
  'overcharge',
  'barrier',
  'slow',
  'fire',
  'catch',
  'life',
];

/** Each button fires the events a gameplay module would; `n` counts presses to vary them. */
const ACTIONS: readonly (readonly [string, (w: World, ball: Ball, n: number) => void])[] = [
  [
    'brick row',
    (w, _b, n) => {
      const row = 2 + (n % 6);
      for (let col = 0; col < 12; col++) {
        const type = 1 + ((col + n) % (BRICKS.length - 1));
        const x = brickCenterX(col);
        const y = brickCenterY(row);
        if (BRICKS[type]?.indestructible) {
          w.events.emit('brickHit', { col, row, type, hpLeft: -1, x, y });
          continue;
        }
        w.events.emit('brickDestroyed', { col, row, type, x, y, cause: 'ball', ball: null });
        const combo = 1 + ((col + n * 5) % 16);
        w.events.emit('scoreChanged', { score: 0, delta: 10 * combo, x, y, combo });
      }
    },
  ],
  [
    'brick hit',
    (w, _b, n) => {
      const type = 1 + (n % (BRICKS.length - 1));
      const hpLeft = BRICKS[type]?.indestructible ? -1 : 1;
      w.events.emit('brickHit', { col: 5, row: 8, type, hpLeft, x: 110, y: 130 });
    },
  ],
  [
    'ball contacts',
    (w, ball) => {
      w.events.emit('ballPaddle', { ball });
      w.events.emit('ballWall', { ball, x: 1, y: 220 });
      w.events.emit('ballWall', { ball, x: WORLD_W - 1, y: 180 });
      w.events.emit('ballCollider', { ball, x: 150, y: 250 });
    },
  ],
  ['combo', (w, _b, n) => w.events.emit('comboChanged', { combo: [4, 8, 16][n % 3] as number })],
  [
    'capsule',
    (w, _b, n) =>
      w.events.emit('capsuleCollected', { kind: KINDS[n % KINDS.length]!, x: 120, y: 368 }),
  ],
  [
    'ball lost',
    (w, _b, n) => {
      w.events.emit('ballLost', { x: 40 + ((n * 53) % 160), left: 0 });
      w.events.emit('lifeLost', { livesLeft: 2 });
    },
  ],
  [
    'barrier',
    (w, _b, n) => {
      if (w.run.effects.barrier > 0) w.events.emit('barrierSaved', { x: 60 + ((n * 37) % 120) });
      w.run.effects.barrier = w.run.effects.barrier > 0 ? 0 : 1;
    },
  ],
  ['boss hit', (w) => w.events.emit('bossHit', { id: 'core', hpLeft: 5, x: 120, y: 90 })],
  ['boss defeated', (w) => w.events.emit('bossDefeated', { id: 'core', x: 120, y: 90 })],
  ['level cleared', (w) => w.events.emit('levelCleared', { levelIndex: 0, score: 0, stars: 3 })],
  ['toast', (w, _b, n) => w.events.emit('toast', { text: `TOAST ${n + 1}` })],
];

registerGallerySection('FX', (root, g) => {
  root.append(
    el('p', {
      class: 'label',
      text: 'Every fx reaction, fired by hand. Shake moves the whole playfield; toasts and the combo flourish stay put. "barrier" toggles the floor line and flashes it when it turns off.',
    }),
  );
  const w = createWorld({ seed: 'gallery' });
  // Hitstop and haptics are left out: the gallery has no loop to freeze.
  const fx = new Fx({ haptic: () => {}, hitstop: () => {} });
  fx.attach(w);
  const ball = w.balls.items[0] as Ball;
  ball.x = 120;
  ball.y = 366;

  const bar = el('div', { class: 'grid' });
  ACTIONS.forEach(([name, fire]) => {
    let n = 0;
    const b = el('button', { text: name });
    b.addEventListener('click', () => fire(w, ball, n++));
    bar.append(b);
  });

  const { canvas, ctx } = pixelCanvas(WORLD_W, WORLD_H, g.zoom, VOID.void);
  const r = new CanvasRenderer(ctx);
  let acc = 0;
  g.animate((dt) => {
    acc = Math.min(acc + dt, 0.1);
    while (acc >= DT) {
      acc -= DT;
      w.time += DT;
      fx.update(DT);
    }
    ctx.fillStyle = VOID.void;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    r.shakeX = fx.shake.x;
    r.shakeY = fx.shake.y;
    // Faint lattice so the shake can be seen.
    for (let y = 28; y < WORLD_H; y += 48) r.rect(0, y, WORLD_W, 1, VOID.indigo);
    for (let x = 0; x < WORLD_W; x += 40) r.rect(x, 0, 1, WORLD_H, VOID.indigo);
    fx.draw(w, r, acc / DT);
    r.shakeX = 0;
    r.shakeY = 0;
    fx.drawOverlay(r);
  });
  root.append(bar, canvas);
});
