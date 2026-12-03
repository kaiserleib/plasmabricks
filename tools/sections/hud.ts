import { hudModule } from '../../src/game/hud';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { VOID } from '../../src/gfx/palette';
import { createWorld } from '../../src/sim/world';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// The HUD over an empty playfield at the three reference heights, cycling through its states.
registerGallerySection('HUD', (root, g) => {
  const grid = el('div', { class: 'grid' });
  const w = createWorld();
  hudModule.init?.(w);
  w.level = {
    id: '1-3',
    name: 'NEON TIDE',
    zone: 1,
    rows: [],
    ballSpeed: 150,
    song: '',
    bg: '',
    boss: 'sunspot',
  };
  w.events.emit('bossSpawned', { id: 'sunspot' });
  w.events.emit('bossHit', { id: 'sunspot', hpLeft: 19, x: 0, y: 0 });
  const views = [400, 460, 520].map((h) => {
    const c = pixelCanvas(240, h, Math.min(g.zoom, 2), VOID.void);
    const r = new CanvasRenderer(c.ctx);
    r.offsetY = Math.floor((h - 400) / 2);
    grid.append(el('div', { class: 'card' }, el('h3', { text: `240×${h}` }), c.canvas));
    return { c, r, h };
  });
  root.append(grid);

  let combo = 1;
  g.animate((dt, t) => {
    const fx = w.run.effects;
    w.time = t;
    w.paddle.energy = Math.max(0, Math.sin(t * 0.8) * 0.6 + 0.5);
    w.paddle.x = 120 + Math.sin(t * 0.5) * 80;
    w.run.score = Math.floor(t * 137);
    w.run.lives = 1 + (Math.floor(t / 3) % 5);
    w.phase = Math.floor(t / 6) % 2 === 0 ? 'serve' : 'play';
    w.run.levelTime = t % 12;
    const c = 1 + (Math.floor(t * 1.5) % 16);
    if (c !== combo) w.events.emit('comboChanged', { combo: (combo = c) });
    w.run.combo = combo;
    fx.wide = 20 - (t % 20);
    fx.fire = Math.max(0, 8 - (t % 12));
    fx.slow = Math.max(0, 10 - (t % 15));
    fx.catch = Math.max(0, 15 - (t % 25));
    fx.overcharge = Math.max(0, 10 - (t % 30));
    fx.barrier = Math.floor(t / 4) % 3;
    for (const s of hudModule.systems ?? []) s.update(w, dt);
    for (const v of views) {
      v.c.ctx.fillStyle = VOID.void;
      v.c.ctx.fillRect(0, 0, 240, v.h);
      for (const l of hudModule.layers ?? []) l.draw(w, v.r, 1);
    }
  });
});
