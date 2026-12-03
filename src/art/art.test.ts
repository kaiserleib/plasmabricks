import { describe, expect, it } from 'vitest';
import { BRICKS } from '../content/bricks';
import { isSnesColor } from '../gfx/palette';
import { getSpriteEntry, type GridSpriteEntry } from '../gfx/sprite';
import { over, paint } from './grid';
import './index';

// [id, w, h, frames]: the sprite contract from docs/art-direction.md (cores are T17's, src/art/cores.sprites.ts).
const CONTRACT: readonly (readonly [string, number, number, number])[] = [
  ['brick_pink', 20, 12, 1],
  ['brick_orange', 20, 12, 1],
  ['brick_yellow', 20, 12, 1],
  ['brick_mint', 20, 12, 1],
  ['brick_cyan', 20, 12, 1],
  ['brick_violet', 20, 12, 1],
  ['brick_chrome', 20, 12, 2],
  ['brick_obsidian', 20, 12, 3],
  ['brick_steel', 20, 12, 1],
  ['brick_cell', 20, 12, 4],
  ['brick_bomb', 20, 12, 2],
  ['brick_prism', 20, 12, 4],
  ['brick_cache', 20, 12, 2],
  ['paddle_l', 6, 8, 1],
  ['paddle_m', 1, 8, 1],
  ['paddle_r', 6, 8, 1],
  ['ball', 7, 7, 1],
  ['ball_fire', 9, 9, 2],
  ['capsule_multiball', 14, 8, 4],
  ['capsule_wide', 14, 8, 4],
  ['capsule_overcharge', 14, 8, 4],
  ['capsule_barrier', 14, 8, 4],
  ['capsule_slow', 14, 8, 4],
  ['capsule_fire', 14, 8, 4],
  ['capsule_catch', 14, 8, 4],
  ['capsule_life', 14, 8, 4],
  ['device_vent', 12, 12, 4],
  ['device_vortex', 16, 16, 4],
  ['device_bumper', 14, 14, 2],
  // Cores: one row of animation frames per phase tint.
  ['core_sunspot', 40, 28, 4],
  ['core_undertow', 40, 28, 12],
  ['core_strobe', 24, 28, 4],
  ['core_mainframe', 40, 28, 6],
];

const ICONS = [
  'icon_life',
  'icon_energy',
  'icon_pause',
  'icon_star',
  'icon_star_empty',
  'icon_lock',
];

function grid(id: string): GridSpriteEntry {
  const e = getSpriteEntry(id);
  if (!e || e.kind !== 'grid') throw new Error(`${id} is not a grid sprite`);
  return e;
}

function alphaAt(e: GridSpriteEntry, frame: number, x: number, y: number): number {
  return e.pixels[frame]!.data[(y * e.w + x) * 4 + 3]!;
}

describe('art kit contract', () => {
  it.each(CONTRACT)('%s is %i×%i with %i frame(s), anchored at its center', (id, w, h, n) => {
    const e = getSpriteEntry(id);
    expect(e, `${id} is not defined`).toBeDefined();
    expect([e!.w, e!.h, e!.frameCount]).toEqual([w, h, n]);
    expect(e!.anchor).toBe('center');
    expect(e!.outline).toBeNull();
  });

  it.each(ICONS)('%s is between 7×7 and 9×9', (id) => {
    const e = getSpriteEntry(id);
    expect(e, `${id} is not defined`).toBeDefined();
    for (const side of [e!.w, e!.h]) {
      expect(side).toBeGreaterThanOrEqual(7);
      expect(side).toBeLessThanOrEqual(9);
    }
  });

  it('every brick in content has its sprite, with a frame per damage state', () => {
    for (const b of BRICKS) {
      if (!b) continue;
      const e = getSpriteEntry(b.sprite);
      expect(e, `${b.sprite} is not defined`).toBeDefined();
      if (!b.indestructible && b.special === 'none') {
        expect(e!.frameCount, b.sprite).toBe(b.hp);
      }
    }
  });

  it('bricks leave the right column and bottom row empty for the lattice gap', () => {
    for (const [id] of CONTRACT.filter(([i]) => i.startsWith('brick_'))) {
      const e = grid(id);
      for (let f = 0; f < e.frameCount; f++) {
        for (let y = 0; y < 12; y++) expect(alphaAt(e, f, 19, y), `${id} f${f} y${y}`).toBe(0);
        for (let x = 0; x < 20; x++) expect(alphaAt(e, f, x, 11), `${id} f${f} x${x}`).toBe(0);
        // The art itself reaches all four edges of its 19×11 area.
        expect(alphaAt(e, f, 9, 0)).toBe(255);
        expect(alphaAt(e, f, 9, 10)).toBe(255);
        expect(alphaAt(e, f, 0, 5)).toBe(255);
        expect(alphaAt(e, f, 18, 5)).toBe(255);
      }
    }
  });

  it('the paddle middle slice continues the caps', () => {
    const l = grid('paddle_l').pixels[0]!;
    const m = grid('paddle_m').pixels[0]!;
    const r = grid('paddle_r').pixels[0]!;
    for (let y = 0; y < 8; y++) {
      const mid = [...m.data.slice(y * 4, y * 4 + 4)];
      expect([...l.data.slice((y * 6 + 5) * 4, (y * 6 + 5) * 4 + 4)], `left row ${y}`).toEqual(mid);
      expect([...r.data.slice(y * 6 * 4, y * 6 * 4 + 4)], `right row ${y}`).toEqual(mid);
    }
  });

  it('animated sprites actually change between frames', () => {
    for (const [id, , , n] of CONTRACT) {
      if (n < 2) continue;
      const e = grid(id);
      for (let f = 1; f < n; f++) {
        expect(e.pixels[f]!.data, `${id} frame ${f}`).not.toEqual(e.pixels[f - 1]!.data);
      }
    }
  });

  it('uses only 15-bit colors', () => {
    for (const id of [...CONTRACT.map(([i]) => i), ...ICONS]) {
      const e = grid(id);
      for (const buf of e.pixels) {
        for (let i = 0; i < buf.data.length; i += 4) {
          if (buf.data[i + 3] === 0) continue;
          const hex = `#${[buf.data[i]!, buf.data[i + 1]!, buf.data[i + 2]!]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')}`;
          if (!isSnesColor(hex)) throw new Error(`${id}: ${hex} is not quantized`);
        }
      }
    }
  });
});

describe('grid helpers', () => {
  it('over() stamps a patch, keeping the base under "." and erasing under "_"', () => {
    expect(over('aaaa\naaaa', 'b.\n_b', 1, 0)).toBe('abaa\na.ba');
  });

  it('over() clips patches that run off the base', () => {
    expect(over('aa\naa', 'bbb\nbbb\nbbb', 1, 1)).toBe('aa\nab');
  });

  it('paint() builds rows from a pixel function', () => {
    expect(paint(3, 2, (x, y) => (x === y ? 'x' : '.'))).toBe('x..\n.x.');
  });
});
