import { hudLayout } from '../game/hud';
import { fxFor } from '../gfx/fx';
import { getPlasmaQuality } from '../gfx/plasma';
import type { Renderer } from '../gfx/renderer';
import type { World } from '../sim/world';

/** A frame whose JavaScript (ticks + render) took longer than this counts as slow. */
export const SLOW_FRAME_MS = 50;
const WINDOW_MS = 1000;
const COLOR = '#78f878';

/** One window's numbers, all ms except the rates. */
export interface PerfWindow {
  /** Frames and sim ticks per second (ticks should read 60 on any display). */
  fps: number;
  tps: number;
  /** Cost of one sim tick. */
  sim: number;
  simMax: number;
  /** Cost of one render pass, present included. */
  render: number;
  renderMax: number;
  /** JavaScript per display frame: every tick it ran plus the render. */
  frame: number;
  frameMax: number;
}

export interface PerfStats extends PerfWindow {
  /** Everything since the last `reset()`: what a perf run asserts on. */
  run: {
    frames: number;
    ticks: number;
    sim: number;
    render: number;
    frame: number;
    frameMax: number;
    /** Frames over `SLOW_FRAME_MS`. */
    slowFrames: number;
    /** Largest gap between two frames (the display's side of the story). */
    intervalMax: number;
  };
  balls: number;
  capsules: number;
  particles: number;
}

/**
 * Frame timing, in one-second windows plus a running total. `main.ts` feeds it; the
 * `?debug` readout draws it and dev `window.__perf()` returns it.
 */
export class DebugOverlay {
  private windowStart = -1;
  private lastFrame = -1;
  // Current window.
  private frames = 0;
  private ticks = 0;
  private simMs = 0;
  private simMax = 0;
  private renderMs = 0;
  private renderMax = 0;
  private frameMax = 0;
  /** Tick time since the last render: a catch-up frame runs several. */
  private pendingSim = 0;
  private last: PerfWindow = {
    fps: 0,
    tps: 0,
    sim: 0,
    simMax: 0,
    render: 0,
    renderMax: 0,
    frame: 0,
    frameMax: 0,
  };
  // Since reset().
  private runFrames = 0;
  private runTicks = 0;
  private runSimMs = 0;
  private runRenderMs = 0;
  private runFrameMax = 0;
  private runSlow = 0;
  private runIntervalMax = 0;

  recordTick(ms: number): void {
    this.ticks++;
    this.simMs += ms;
    this.pendingSim += ms;
    if (ms > this.simMax) this.simMax = ms;
    this.runTicks++;
    this.runSimMs += ms;
  }

  /** Ends a display frame: `renderMs` is its render pass, `nowMs` any monotonic clock. */
  recordFrame(renderMs: number, nowMs: number): void {
    const frame = this.pendingSim + renderMs;
    this.pendingSim = 0;
    this.frames++;
    this.renderMs += renderMs;
    if (renderMs > this.renderMax) this.renderMax = renderMs;
    if (frame > this.frameMax) this.frameMax = frame;
    this.runFrames++;
    this.runRenderMs += renderMs;
    if (frame > this.runFrameMax) this.runFrameMax = frame;
    if (frame > SLOW_FRAME_MS) this.runSlow++;
    if (this.lastFrame >= 0 && nowMs - this.lastFrame > this.runIntervalMax) {
      this.runIntervalMax = nowMs - this.lastFrame;
    }
    this.lastFrame = nowMs;

    if (this.windowStart < 0) this.windowStart = nowMs;
    const elapsed = nowMs - this.windowStart;
    if (elapsed < WINDOW_MS) return;
    const frames = this.frames;
    this.last = {
      fps: (frames * 1000) / elapsed,
      tps: (this.ticks * 1000) / elapsed,
      sim: this.ticks > 0 ? this.simMs / this.ticks : 0,
      simMax: this.simMax,
      render: this.renderMs / frames,
      renderMax: this.renderMax,
      frame: (this.simMs + this.renderMs) / frames,
      frameMax: this.frameMax,
    };
    this.windowStart = nowMs;
    this.frames = this.ticks = 0;
    this.simMs = this.simMax = this.renderMs = this.renderMax = this.frameMax = 0;
  }

  /** Starts the running total (and the window) afresh, e.g. after warm-up or a pause. */
  reset(): void {
    this.windowStart = this.lastFrame = -1;
    this.frames = this.ticks = 0;
    this.simMs = this.simMax = this.renderMs = this.renderMax = this.frameMax = 0;
    this.pendingSim = 0;
    this.runFrames = this.runTicks = this.runSlow = 0;
    this.runSimMs = this.runRenderMs = this.runFrameMax = this.runIntervalMax = 0;
  }

  /** Allocates; for the dev hook, not for the frame loop. */
  stats(world: World | null = null): PerfStats {
    const f = this.runFrames;
    return {
      ...this.last,
      run: {
        frames: f,
        ticks: this.runTicks,
        sim: this.runTicks > 0 ? this.runSimMs / this.runTicks : 0,
        render: f > 0 ? this.runRenderMs / f : 0,
        frame: f > 0 ? (this.runSimMs + this.runRenderMs) / f : 0,
        frameMax: this.runFrameMax,
        slowFrames: this.runSlow,
        intervalMax: this.runIntervalMax,
      },
      balls: world ? world.balls.count : 0,
      capsules: world ? world.capsules.count : 0,
      particles: world ? (fxFor(world)?.particles.count ?? 0) : 0,
    };
  }

  /** Drawn in buffer coordinates, under the HUD's top row (score, level name, lives). */
  draw(r: Renderer, world: World | null): void {
    const offsetY = r.offsetY;
    const sx = r.shakeX;
    const sy = r.shakeY;
    r.offsetY = r.shakeX = r.shakeY = 0;
    const s = this.last;
    const o = { color: COLOR, font: 'small' } as const;
    // Clear of the HUD's 9 px top row, band or no band.
    const y = hudLayout().topRowY + 12;
    r.text(`FPS ${s.fps.toFixed(0)} TPS ${s.tps.toFixed(0)} ${getPlasmaQuality()}`, 2, y, o);
    r.text(`SIM ${s.sim.toFixed(2)} MAX ${s.simMax.toFixed(1)}`, 2, y + 7, o);
    r.text(`RND ${s.render.toFixed(2)} MAX ${s.renderMax.toFixed(1)}`, 2, y + 14, o);
    r.text(`FRM ${s.frame.toFixed(2)} MAX ${s.frameMax.toFixed(1)}`, 2, y + 21, o);
    if (world) {
      const particles = fxFor(world)?.particles.count ?? 0;
      r.text(`B${world.balls.count} C${world.capsules.count} P${particles}`, 2, y + 28, o);
    }
    r.offsetY = offsetY;
    r.shakeX = sx;
    r.shakeY = sy;
  }
}
