import type { GameModule } from '../../game/module';
import { WORLD_H, WORLD_W, type Fluid } from '../../sim/types';
import type { Renderer } from '../renderer';
import { shadePlasma } from './shade';

export { shadePlasma } from './shade';

export type PlasmaQuality = 'high' | 'low';

/** Strength of the wide glow pass (high quality only). */
const BLOOM_ALPHA = 0.5;

let quality: PlasmaQuality = 'high';

/** 'low' skips the bloom pass: one scaled blit per frame instead of four. */
export function setPlasmaQuality(q: PlasmaQuality): void {
  quality = q;
}

export function getPlasmaQuality(): PlasmaQuality {
  return quality;
}

interface Surfaces {
  w: number;
  h: number;
  /** Grid-resolution dye image. */
  base: HTMLCanvasElement;
  baseCtx: CanvasRenderingContext2D;
  image: ImageData;
  /** Half and quarter resolution copies; upscaling the quarter one is the bloom. */
  half: HTMLCanvasElement;
  halfCtx: CanvasRenderingContext2D;
  quarter: HTMLCanvasElement;
  quarterCtx: CanvasRenderingContext2D;
}

let surfaces: Surfaces | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('plasma: no 2d context');
  ctx.imageSmoothingEnabled = true;
  // Every blit into these replaces the whole surface, so no clear is needed.
  ctx.globalCompositeOperation = 'copy';
  return [c, ctx];
}

// Created on first draw so importing this module needs no DOM.
function getSurfaces(w: number, h: number): Surfaces {
  if (surfaces && surfaces.w === w && surfaces.h === h) return surfaces;
  const [base, baseCtx] = makeCanvas(w, h);
  const [half, halfCtx] = makeCanvas(Math.ceil(w / 2), Math.ceil(h / 2));
  const [quarter, quarterCtx] = makeCanvas(Math.ceil(w / 4), Math.ceil(h / 4));
  surfaces = {
    w,
    h,
    base,
    baseCtx,
    image: baseCtx.createImageData(w, h),
    half,
    halfCtx,
    quarter,
    quarterCtx,
  };
  return surfaces;
}

/**
 * Draws a fluid's dye over the playfield: additive, smoothed, with a cheap bloom.
 * Needs no World, so menus can run their own decorative fluid through it.
 */
export function drawPlasma(r: Renderer, fluid: Fluid): void {
  const s = getSurfaces(fluid.w, fluid.h);
  shadePlasma(fluid, s.image.data);
  s.baseCtx.putImageData(s.image, 0, 0);

  const ctx = r.ctx;
  const x = Math.round(r.shakeX);
  const y = Math.round(r.offsetY + r.shakeY);
  const prevOp = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;
  ctx.imageSmoothingEnabled = true;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(s.base, x, y, WORLD_W, WORLD_H);
  if (quality === 'high') {
    s.halfCtx.drawImage(s.base, 0, 0, s.half.width, s.half.height);
    s.quarterCtx.drawImage(s.half, 0, 0, s.quarter.width, s.quarter.height);
    ctx.globalAlpha = BLOOM_ALPHA;
    ctx.drawImage(s.quarter, x, y, WORLD_W, WORLD_H);
  }
  ctx.globalAlpha = prevAlpha;
  ctx.globalCompositeOperation = prevOp;
  ctx.imageSmoothingEnabled = false;
}

export const plasmaModule: GameModule = {
  name: 'plasma',
  layers: [
    {
      name: 'plasma',
      z: 10,
      draw(w, r) {
        drawPlasma(r, w.fluid);
      },
    },
  ],
};
