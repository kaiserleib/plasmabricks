// App icons composed from the game's own sprites and palette, so the PWA carries no
// hand-made image files. Pure: returns RGBA buffers.
import '../../src/art/bricks.sprites';
import '../../src/art/paddle.sprites';
import { CYAN, PINK, VOID } from '../../src/gfx/palette';
import { getSpriteEntry, parseHex, type PixelBuffer } from '../../src/gfx/sprite';

export type IconStyle =
  /** Full-bleed square (PWA "any", apple-touch-icon, favicon). */
  | 'square'
  /** Same art inside the 80% maskable safe zone, the backdrop running to the edges. */
  | 'maskable';

// The unquantized void, so the icon's edge matches the manifest's theme and background color.
export const ICON_BG = '#0d0221';

/** The scene is drawn on a 64×64 "art pixel" grid; maskable icons add a margin around it. */
const ART = 64;
const MARGIN: Record<IconStyle, number> = { square: 0, maskable: 8 };

type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const c = parseHex('icon', hex);
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
}

function spritePixels(id: string): PixelBuffer {
  const e = getSpriteEntry(id);
  if (!e || e.kind !== 'grid') throw new Error(`pwa icon: sprite "${id}" missing`);
  return e.pixels[0] as PixelBuffer;
}

function put(dst: PixelBuffer, x: number, y: number, c: Rgb): void {
  if (x < 0 || y < 0 || x >= dst.w || y >= dst.h) return;
  const i = (y * dst.w + x) * 4;
  dst.data[i] = c[0];
  dst.data[i + 1] = c[1];
  dst.data[i + 2] = c[2];
  dst.data[i + 3] = 255;
}

function blit(dst: PixelBuffer, src: PixelBuffer, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const j = (y * src.w + x) * 4;
      if ((src.data[j + 3] ?? 0) === 0) continue;
      put(dst, ox + x, oy + y, [src.data[j] ?? 0, src.data[j + 1] ?? 0, src.data[j + 2] ?? 0]);
    }
  }
}

// Swirl bands from the rim inwards: each arm brightens towards the white-hot eye.
const PINK_ARM = [PINK.outline, PINK.dark, PINK.base, PINK.light].map(rgb);
const CYAN_ARM = [CYAN.outline, CYAN.dark, CYAN.base, CYAN.light].map(rgb);
const BETWEEN = [ICON_BG, VOID.indigo, VOID.grid, VOID.haze].map(rgb);

/** A two-arm pink/cyan spiral around (cx, cy), posterized to ramp steps. */
function swirlAt(x: number, y: number, cx: number, cy: number): Rgb {
  const dx = x + 0.5 - cx;
  const dy = y + 0.5 - cy;
  const r = Math.hypot(dx, dy);
  const reach = 30;
  if (r >= reach) return BETWEEN[0] as Rgb;
  // Log spiral: constant pitch, so the arms keep their shape at every radius.
  const phase = Math.atan2(dy, dx) - 1.9 * Math.log(r);
  const v = Math.cos(phase);
  const band = Math.min(3, Math.floor((1 - r / reach) ** 1.5 * 5));
  if (v > 0.35) return PINK_ARM[band] as Rgb;
  if (v < -0.35) return CYAN_ARM[band] as Rgb;
  return BETWEEN[Math.max(0, band - 1)] as Rgb;
}

const BRICK_ROWS: readonly (readonly (string | null)[])[] = [
  ['pink', 'orange', 'yellow'],
  ['violet', 'cyan', 'mint'],
  // The middle brick is gone: the ball just broke it and the plasma shows through.
  ['yellow', null, 'pink'],
];

/** The 64×64 scene (plus `margin` art pixels of backdrop on every side) at 1 px per art pixel. */
export function renderScene(margin = 0): PixelBuffer {
  const size = ART + margin * 2;
  const img: PixelBuffer = { w: size, h: size, data: new Uint8ClampedArray(size * size * 4) };
  const cx = margin + 32;
  const cy = margin + 43;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) put(img, x, y, swirlAt(x, y, cx, cy));

  BRICK_ROWS.forEach((row, ry) => {
    row.forEach((name, rx) => {
      if (name)
        blit(img, spritePixels(`brick_${name}`), margin + 2 + rx * 20, margin + 3 + ry * 12);
    });
  });

  const capL = spritePixels('paddle_l');
  const mid = spritePixels('paddle_m');
  const capR = spritePixels('paddle_r');
  const midW = 18;
  const px = margin + Math.floor((ART - capL.w - midW - capR.w) / 2);
  const py = margin + 53;
  blit(img, capL, px, py);
  for (let i = 0; i < midW; i++) blit(img, mid, px + capL.w + i, py);
  blit(img, capR, px + capL.w + midW, py);

  // A ring of void keeps the cyan ball readable over the cyan arm.
  const ball = spritePixels('ball');
  const bx = margin + 36;
  const by = margin + 36;
  const halo = rgb(ICON_BG);
  for (let y = -2; y < ball.h + 2; y++) {
    for (let x = -2; x < ball.w + 2; x++) {
      if (Math.hypot(x + 0.5 - ball.w / 2, y + 0.5 - ball.h / 2) < ball.w / 2 + 1.6)
        put(img, bx + x, by + y, halo);
    }
  }
  blit(img, ball, bx, by);
  return img;
}

/** Nearest-neighbor upscale by an integer factor: keeps the pixel art crisp. */
function upscale(src: PixelBuffer, k: number): PixelBuffer {
  const w = src.w * k;
  const h = src.h * k;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = (Math.floor(y / k) * src.w + Math.floor(x / k)) * 4;
      data.set(src.data.subarray(j, j + 4), (y * w + x) * 4);
    }
  }
  return { w, h, data };
}

/** Area-average downscale, for sizes that are not an integer multiple of the art grid. */
function downscale(src: PixelBuffer, size: number): PixelBuffer {
  const data = new Uint8ClampedArray(size * size * 4);
  const f = src.w / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const x0 = x * f;
      const y0 = y * f;
      const acc = [0, 0, 0, 0];
      let total = 0;
      for (let sy = Math.floor(y0); sy < Math.min(src.h, Math.ceil(y0 + f)); sy++) {
        const wy = Math.min(sy + 1, y0 + f) - Math.max(sy, y0);
        for (let sx = Math.floor(x0); sx < Math.min(src.w, Math.ceil(x0 + f)); sx++) {
          const wgt = wy * (Math.min(sx + 1, x0 + f) - Math.max(sx, x0));
          const j = (sy * src.w + sx) * 4;
          for (let c = 0; c < 4; c++) acc[c] = (acc[c] ?? 0) + (src.data[j + c] ?? 0) * wgt;
          total += wgt;
        }
      }
      const i = (y * size + x) * 4;
      for (let c = 0; c < 4; c++) data[i + c] = Math.round((acc[c] ?? 0) / total);
    }
  }
  return { w: size, h: size, data };
}

/** Renders a `size`×`size` opaque RGBA icon. */
export function renderIcon(size: number, style: IconStyle): PixelBuffer {
  const scene = renderScene(MARGIN[style]);
  const big = upscale(scene, Math.max(1, Math.ceil(size / scene.w)));
  return big.w === size ? big : downscale(big, size);
}

/** Launcher and splash art for the native shells, besides the plain `square` icon. */
export type NativeStyle =
  | 'square'
  /** Android legacy round launcher: the maskable art cut to a circle. */
  | 'round'
  /** Android adaptive foreground: the scene inside the 66% safe zone, transparent around it. */
  | 'foreground'
  /** Launch screen, any aspect: the scene small and centred on the void. */
  | 'splash';

const NATIVE_FILL: Record<'foreground' | 'splash', number> = { foreground: 0.6, splash: 0.4 };

/** Renders a `w`×`h` RGBA launcher icon or splash for the iOS and Android projects. */
export function renderNativeAsset(w: number, h: number, style: NativeStyle): PixelBuffer {
  if (style === 'square') return renderIcon(Math.min(w, h), 'square');
  if (style === 'round') {
    const img = renderIcon(Math.min(w, h), 'maskable');
    const r2 = (img.w / 2) ** 2;
    for (let y = 0; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        if ((x + 0.5 - img.w / 2) ** 2 + (y + 0.5 - img.h / 2) ** 2 > r2)
          img.data[(y * img.w + x) * 4 + 3] = 0;
      }
    }
    return img;
  }
  const out: PixelBuffer = { w, h, data: new Uint8ClampedArray(w * h * 4) };
  if (style === 'splash') {
    const bg = rgb(ICON_BG);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(out, x, y, bg);
  }
  const target = Math.min(w, h) * NATIVE_FILL[style];
  // Whole multiples of the art grid stay crisp; tiny densities fall back to averaging.
  const size = target >= ART ? Math.floor(target / ART) * ART : Math.round(target);
  blit(out, renderIcon(size, 'square'), Math.floor((w - size) / 2), Math.floor((h - size) / 2));
  return out;
}
