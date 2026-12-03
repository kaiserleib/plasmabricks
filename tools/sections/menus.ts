import '../../src/art';
import type { Scene } from '../../src/engine/scene';
import { CanvasRenderer } from '../../src/gfx/canvasRenderer';
import { VOID } from '../../src/gfx/palette';
import { LevelSelectScene } from '../../src/scenes/LevelSelectScene';
import { SettingsOverlay } from '../../src/scenes/SettingsOverlay';
import { TitleScene } from '../../src/scenes/TitleScene';
import { setCampaignOverride, standInCampaign } from '../../src/ui';
import { el, pixelCanvas, registerGallerySection } from '../galleryRegistry';

// The menu screens, drawn by the real scenes (display only: nothing here takes input).
registerGallerySection('Menus', (root, g) => {
  setCampaignOverride(standInCampaign(20));
  const levels = new LevelSelectScene();
  levels.enter(7);
  const screens: [string, Scene][] = [
    ['Title', new TitleScene()],
    ['Level select', levels],
    ['Settings', new SettingsOverlay()],
  ];
  const grid = el('div', { class: 'grid' });
  const views = screens.map(([name, scene]) => {
    const c = pixelCanvas(240, 400, Math.min(g.zoom, 2), VOID.void);
    grid.append(el('div', { class: 'card' }, el('h3', { text: name }), c.canvas));
    return { scene, c, r: new CanvasRenderer(c.ctx) };
  });
  root.append(grid);
  g.animate((dt) => {
    for (const v of views) {
      v.scene.update(Math.min(dt, 0.05));
      v.c.ctx.fillStyle = VOID.indigo;
      v.c.ctx.fillRect(0, 0, 240, 400);
      v.scene.render(v.r, 1);
    }
  });
  return () => setCampaignOverride(null);
});
