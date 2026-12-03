import '../../src/art';
import { CORES, type CoreId } from '../../src/content/bosses';
import { bossModule } from '../../src/game/boss';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { VOID } from '../../src/gfx/palette';
import { brickCenterX, brickCenterY, brickDef, loadBricks } from '../../src/sim/bricks';
import { spawnBall } from '../../src/sim/spawn';
import { BRICK_COLS, BRICK_ROWS, CELL, GRID_W } from '../../src/sim/types';
import { createWorld, type World } from '../../src/sim/world';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

const W = 240;
const H = 220;
const DT = 1 / 60;

// A core arena: bricks everywhere but the open middle, batteries in the top row.
const ROWS = [
  'PaaPaaaaPaaP',
  'bbbbbbbbbbbb',
  'cccccccccccc',
  'ddd......ddd',
  'eee......eee',
  'fff......fff',
  'aaa......aaa',
  'bbb......bbb',
];

const IDS: readonly CoreId[] = ['sunspot', 'undertow', 'strobe', 'mainframe'];

function load(w: World, boss: CoreId): void {
  w.level = {
    id: 'core',
    name: 'CORE',
    zone: 1,
    rows: ROWS,
    ballSpeed: 150,
    song: '',
    bg: '',
    boss,
  };
  w.colliders.length = 0;
  w.balls.clear();
  w.fluid.clear();
  loadBricks(w, ROWS);
  w.phase = 'play';
  w.events.emit('levelStarted', { levelIndex: 0 });
}

/** The plasma as flat cells: enough to see telegraphs and attacks without the real renderer. */
function drawDye(ctx: CanvasRenderingContext2D, w: World): void {
  const f = w.fluid;
  const rows = Math.ceil(H / CELL);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      const i = gx + gy * GRID_W;
      const r = f.r[i] as number;
      const g = f.g[i] as number;
      const b = f.b[i] as number;
      if (r + g + b < 0.03) continue;
      const c = (v: number): number => Math.min(255, Math.round(v * 255));
      ctx.fillStyle = `rgb(${c(r)},${c(g)},${c(b)})`;
      ctx.fillRect(gx * CELL, gy * CELL, CELL, CELL);
    }
  }
}

function drawBricks(r: CanvasRenderer, w: World): void {
  for (let row = 0; row < BRICK_ROWS; row++) {
    for (let col = 0; col < BRICK_COLS; col++) {
      const def = brickDef(w.bricks.type[col + row * BRICK_COLS] as number);
      if (def) r.sprite(def.sprite, brickCenterX(col), brickCenterY(row));
    }
  }
}

registerGallerySection('Cores', (root, g) => {
  root.append(
    el('p', {
      class: 'label',
      text: 'The four cores running live in a test arena (flat dye cells stand in for the plasma). HIT deals one damage, so phases, tints and the death sequence can be stepped through; BATTERIES breaks the Mainframe shield. A defeated core respawns.',
    }),
  );
  const grid = el('div', { class: 'grid' });
  for (const id of IDS) {
    const w = createWorld({ seed: id });
    bossModule.init?.(w);
    const system = bossModule.systems?.[0];
    const layer = bossModule.layers?.[0];
    let hp = CORES[id].hp;
    let respawnIn = 0;
    w.events.on('bossSpawned', (e) => (hp = e.maxHp ?? 0));
    w.events.on('bossHit', (e) => (hp = e.hpLeft));
    w.events.on('bossDefeated', () => (respawnIn = 1.5));
    load(w, id);

    const { canvas, ctx } = pixelCanvas(W, H, Math.min(g.zoom, 2));
    const r = new CanvasRenderer(ctx);
    const label = el('span', { class: 'label' });

    const hitBtn = el('button', { text: 'HIT' });
    hitBtn.addEventListener('click', () => {
      const c = w.colliders.find((k) => k.shape === 'box' && k.active);
      const ball = spawnBall(w, 0, 0, 0, -150);
      if (!c || !ball) return;
      ball.x = c.x;
      ball.y = c.y + c.hh + ball.r;
      c.onHit?.(w, ball, c);
      w.balls.release(ball);
      w.balls.compact();
    });
    const batBtn = el('button', { text: 'BATTERIES' });
    batBtn.addEventListener('click', () => {
      for (let i = 0; i < w.bricks.type.length; i++) {
        if (brickDef(w.bricks.type[i] as number)?.special === 'cell') w.bricks.type[i] = 0;
      }
    });

    let acc = 0;
    g.animate((dt) => {
      acc = Math.min(acc + dt, 0.1);
      while (acc >= DT) {
        acc -= DT;
        w.tick++;
        w.time += DT;
        w.fluid.step(DT);
        system?.update(w, DT);
        if (respawnIn > 0 && (respawnIn -= DT) <= 0) load(w, id);
      }
      ctx.fillStyle = VOID.void;
      ctx.fillRect(0, 0, W, H);
      drawDye(ctx, w);
      drawBricks(r, w);
      layer?.draw(w, r, 1);
      label.textContent = `hp ${hp}/${CORES[id].hp}`;
    });

    const row = el('div', { class: 'row' }, hitBtn, label);
    if (id === 'mainframe') row.append(batBtn);
    grid.append(el('div', { class: 'card' }, el('h3', { text: id }), canvas, row));
  }
  root.append(grid);
});
