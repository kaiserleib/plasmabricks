import type { GameModule } from '../game/module';
import type { Renderer } from '../gfx/renderer';
import { buildTheme, resolveThemeId, type BuiltTheme, type ThemeId } from './themes';

export { THEME_IDS, resolveThemeId, type ThemeId } from './themes';

interface CachedTheme {
  built: BuiltTheme;
  canvas: HTMLCanvasElement;
}

// One entry per theme, rebuilt only if the logical size changes (rotation, resize).
const cache = new Map<ThemeId, CachedTheme>();

function getTheme(id: ThemeId, w: number, h: number): CachedTheme {
  const hit = cache.get(id);
  if (hit && hit.built.w === w && hit.built.h === h) return hit;
  const built = buildTheme(id, w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('background: no 2d context');
  const image = ctx.createImageData(w, h);
  image.data.set(built.pixels);
  ctx.putImageData(image, 0, 0);
  const entry = { built, canvas };
  cache.set(id, entry);
  return entry;
}

/**
 * Fills the whole logical canvas (HUD bands included) with a theme: `title`,
 * `zone1`..`zone4`; anything else draws `zone1`. `t` in seconds drives the
 * animated parts. Ignores `offsetY` and shake: the backdrop stays put.
 */
export function drawBackground(r: Renderer, themeId: string | null | undefined, t: number): void {
  const theme = getTheme(resolveThemeId(themeId), r.width, r.height);
  r.ctx.drawImage(theme.canvas, 0, 0);
  theme.built.animate(r.ctx, t);
}

export const backgroundModule: GameModule = {
  name: 'background',
  layers: [
    {
      name: 'background',
      z: 0,
      draw(w, r) {
        drawBackground(r, w.level?.bg, w.time);
      },
    },
  ],
};
