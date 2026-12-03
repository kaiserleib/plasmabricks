import type { Scene } from '../engine/scene';
import type { Renderer } from '../gfx/renderer';

/** Placeholder until the game's scenes exist: proves the loop, display and font work. */
export class BootScene implements Scene {
  private t = 0;

  enter(): void {}
  exit(): void {}

  update(dt: number): void {
    this.t += dt;
  }

  render(r: Renderer): void {
    const { width, height } = r.ctx.canvas;
    r.rect(0, 0, width, height, '#000000');
    r.text('PLASMABRICKS', width / 2, height / 2 - 8, { align: 'center', shadow: true });
    if (Math.floor(this.t * 2) % 2 === 0)
      r.text('scaffold ready', width / 2, height / 2 + 8, { align: 'center' });
  }
}
