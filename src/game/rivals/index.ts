import { RIVALS, ventAccel } from '../../content/devices';
import { CHROME, CYAN, WHITE } from '../../gfx/palette';
import type { Renderer } from '../../gfx/renderer';
import { DYE_OUT, rotateDye } from '../../sim/hue';
import type { World } from '../../sim/world';
import type { GameModule } from '../module';

const TAU = Math.PI * 2;
const ACCEL = ventAccel(RIVALS.power, RIVALS.radius);

/** 0..1 output of rival jet `i` at `time`: each is open for `on` s of every `period`, with soft edges. */
export function rivalLevel(time: number, i: number): number {
  const j = RIVALS.jets[i];
  if (!j) return 0;
  const t = (time + RIVALS.period - j.phase) % RIVALS.period;
  if (t >= RIVALS.on) return 0;
  const edge = Math.min(t, RIVALS.on - t) / RIVALS.ramp;
  return edge >= 1 ? 1 : edge * edge * (3 - 2 * edge);
}

function update(w: World, dt: number): void {
  const share = RIVALS.zonePower[(w.level?.zone ?? 1) - 1] ?? 1;
  // Speed goes with the square root of the push.
  const push = ACCEL * share * share * dt;
  for (let i = 0; i < RIVALS.jets.length; i++) {
    const j = RIVALS.jets[i]!;
    const k = rivalLevel(w.time, i);
    if (k <= 0) continue;
    // The nozzle swings slowly so the jet sheds eddies instead of standing as a column.
    const ang = j.dir + Math.sin(w.time * TAU * RIVALS.swayHz + i * 1.7) * RIVALS.sway;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const mx = j.x + Math.cos(j.dir) * 6;
    const my = j.y + Math.sin(j.dir) * 6;
    const a = push * k;
    w.fluid.addForce(mx, my, dx * a, dy * a, RIVALS.radius);
    const dye = RIVALS.dyeRate * k * dt;
    rotateDye(w.time, j.dye[0], j.dye[1], j.dye[2]);
    w.fluid.addDye(mx, my, DYE_OUT[0] * dye, DYE_OUT[1] * dye, DYE_OUT[2] * dye, RIVALS.dyeRadius);
  }
}

function draw(w: World, r: Renderer): void {
  for (let i = 0; i < RIVALS.jets.length; i++) {
    const j = RIVALS.jets[i]!;
    const k = rivalLevel(w.time, i);
    const vertical = Math.abs(Math.sin(j.dir)) > 0.7;
    const hw = vertical ? 7 : 2;
    const hh = vertical ? 2 : 7;
    r.rect(j.x - hw - 1, j.y - hh - 1, hw * 2 + 2, hh * 2 + 2, CHROME.dark);
    r.rect(j.x - hw, j.y - hh, hw * 2, hh * 2, CHROME.base);
    if (k > 0) {
      r.ctx.globalAlpha = 0.35 + 0.65 * k;
      r.rect(j.x - hw + 1, j.y - hh + 1, hw * 2 - 2, hh * 2 - 2, k > 0.6 ? WHITE : CYAN.hot);
      r.ctx.globalAlpha = 1;
    }
  }
}

/**
 * The house's nozzles in the ceiling and side walls. They stand in for the second
 * player the game doesn't have: they blow back against the paddle's plume.
 */
export const rivalsModule: GameModule = {
  name: 'rivals',
  systems: [{ name: 'rivals', update }],
  layers: [{ name: 'rivals', z: 21, draw }],
};
