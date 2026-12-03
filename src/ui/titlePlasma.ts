import { STEP } from '../engine/loop';
import { drawPlasma } from '../gfx/plasma';
import type { Renderer } from '../gfx/renderer';
import { createFluid } from '../sim/fluid';
import type { Fluid } from '../sim/types';

interface Emitter {
  /** Orbit centre and radii, playfield px. */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Orbit speed, rad/s, and phase. */
  w: number;
  phase: number;
  dye: readonly [number, number, number];
}

/** Dye added per second at each emitter; the fluid's own fade settles it at a soft glow. */
const DYE_RATE = 2.2;
/** Velocity added per second along the emitter's path, px/s². */
const PUSH = 520;
const RADIUS = 16;
/** The y the orbits below are written around. */
const BASE_Y = 130;

// Three slow orbits around where the logo sits: pink, cyan and violet chasing each other.
const EMITTERS: readonly Emitter[] = [
  { cx: 78, cy: 118, rx: 52, ry: 40, w: 0.55, phase: 0, dye: [1, 0.16, 0.62] },
  { cx: 162, cy: 122, rx: 50, ry: 46, w: -0.47, phase: 2.1, dye: [0.18, 0.89, 0.9] },
  { cx: 120, cy: 150, rx: 84, ry: 30, w: 0.31, phase: 4.2, dye: [0.62, 0.3, 1] },
];

/**
 * A real fluid, stirred by scripted emitters instead of a paddle, for the plasma
 * drifting behind the title logo. Presentation only: it has its own clock and no World.
 */
export class TitlePlasma {
  readonly fluid: Fluid = createFluid();
  private t = 0;

  /** `anchorY` is the buffer y the orbits centre on (the logo's middle). */
  update(dt: number, anchorY: number): void {
    this.t += dt;
    const shift = anchorY - BASE_Y;
    for (const e of EMITTERS) {
      const a = this.t * e.w + e.phase;
      const x = e.cx + Math.cos(a) * e.rx;
      const y = e.cy + shift + Math.sin(a * 1.3) * e.ry;
      // Push along the path so the dye is drawn out into ribbons.
      const dx = -Math.sin(a) * e.rx * e.w;
      const dy = Math.cos(a * 1.3) * e.ry * e.w * 1.3;
      const len = Math.hypot(dx, dy) || 1;
      this.fluid.addForce(x, y, (dx / len) * PUSH * dt, (dy / len) * PUSH * dt, RADIUS);
      const k = DYE_RATE * dt;
      this.fluid.addDye(x, y, e.dye[0] * k, e.dye[1] * k, e.dye[2] * k, RADIUS);
    }
    this.fluid.step(dt);
  }

  /** Runs the fluid ahead so the screen doesn't open on an empty field. */
  prewarm(seconds: number, anchorY: number): void {
    for (let t = 0; t < seconds; t += STEP) this.update(STEP, anchorY);
  }

  draw(r: Renderer): void {
    drawPlasma(r, this.fluid);
  }
}
