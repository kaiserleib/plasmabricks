import { expect, type CDPSession, type Page } from '@playwright/test';

// Everything here goes through the dev-only hooks `window.__scene` and `window.__perf`
// (src/main.ts), so taps land on real item rects instead of hard-coded coordinates.

export interface Point {
  x: number;
  y: number;
}

export interface WorldProbe {
  tick: number;
  phase: string;
  paddleX: number;
  energy: number;
  emit: number;
  balls: number;
  ballX: number;
  bricksBroken: number;
  lives: number;
  /** Total dye on the fluid grid: above zero once the paddle has emitted. */
  dye: number;
}

export interface PerfRun {
  frames: number;
  ticks: number;
  sim: number;
  render: number;
  frame: number;
  frameMax: number;
  slowFrames: number;
  intervalMax: number;
}

export interface PerfStats {
  fps: number;
  tps: number;
  run: PerfRun;
  balls: number;
  capsules: number;
  particles: number;
}

/** Console errors and uncaught exceptions; assert it is empty at the end of a test. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

export function sceneName(page: Page): Promise<string | undefined> {
  return page.evaluate(() =>
    (window as unknown as { __scene?: { name(): string } }).__scene?.name(),
  );
}

export async function waitForScene(page: Page, name: string): Promise<void> {
  await expect.poll(() => sceneName(page), { timeout: 15_000, message: name }).toBe(name);
}

/** Waits for `scene` to be on top with item `id` laid out, then taps the item's centre. */
export async function tapItem(page: Page, scene: string, id: string): Promise<void> {
  let at: Point | null = null;
  await expect
    .poll(
      async () => {
        at = await page.evaluate(
          ([scene, id]) => {
            const s = (
              window as unknown as {
                __scene?: {
                  name(): string;
                  items(): { id: string; cssX: number; cssY: number }[];
                };
              }
            ).__scene;
            if (!s || s.name() !== scene) return null;
            const it = s.items().find((i) => i.id === id);
            return it ? { x: it.cssX, y: it.cssY } : null;
          },
          [scene, id] as const,
        );
        return at !== null;
      },
      { timeout: 15_000, message: `${scene} item "${id}"` },
    )
    .toBe(true);
  // Menus ignore input for a moment after they open; scene changes run from update().
  await page.waitForTimeout(250);
  const p = at as unknown as Point;
  await page.touchscreen.tap(p.x, p.y);
}

export function probe(page: Page): Promise<WorldProbe | null> {
  return page.evaluate(() => {
    interface W {
      tick: number;
      phase: string;
      paddle: { x: number; energy: number; emit: number };
      balls: { count: number; items: { x: number }[] };
      run: { bricksBroken: number; lives: number };
      fluid: { r: Float32Array; g: Float32Array; b: Float32Array };
    }
    const w = (window as unknown as { __scene?: { world(): W | null } }).__scene?.world();
    if (!w) return null;
    let dye = 0;
    const { r, g, b } = w.fluid;
    for (let i = 0; i < r.length; i++) dye += r[i]! + g[i]! + b[i]!;
    return {
      tick: w.tick,
      phase: w.phase,
      paddleX: w.paddle.x,
      energy: w.paddle.energy,
      emit: w.paddle.emit,
      balls: w.balls.count,
      ballX: w.balls.count > 0 ? w.balls.items[0]!.x : w.paddle.x,
      bricksBroken: w.run.bricksBroken,
      lives: w.run.lives,
      dye,
    };
  });
}

/** CSS-px centre of the HUD pause button. */
export function pausePoint(page: Page): Promise<Point> {
  return page.evaluate(() => {
    const p = (
      window as unknown as { __scene: { pause(): { cssX: number; cssY: number } } }
    ).__scene.pause();
    return { x: p.cssX, y: p.cssY };
  });
}

/** A spot in the lower playfield, clear of the HUD: where a thumb rests. */
export async function thumbPoint(page: Page): Promise<Point> {
  const v = page.viewportSize();
  if (!v) throw new Error('no viewport');
  return { x: v.width / 2, y: v.height * 0.7 };
}

/** Taps until the ball is in flight (a tap during a level intro can be swallowed). */
export async function serve(page: Page): Promise<void> {
  const at = await thumbPoint(page);
  await expect
    .poll(
      async () => {
        const w = await probe(page);
        if (w?.phase === 'play') return true;
        await page.touchscreen.tap(at.x, at.y);
        return false;
      },
      { timeout: 15_000, intervals: [300], message: 'serve' },
    )
    .toBe(true);
}

/** One finger held on the screen: the floating stick. */
export class Finger {
  private downAt: Point | null = null;

  private constructor(private readonly cdp: CDPSession) {}

  static async on(page: Page): Promise<Finger> {
    return new Finger(await page.context().newCDPSession(page));
  }

  get isDown(): boolean {
    return this.downAt !== null;
  }

  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', p: Point | null): Promise<unknown> {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: p ? [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [],
    });
  }

  async down(p: Point): Promise<void> {
    if (this.downAt) await this.up();
    this.downAt = p;
    await this.send('touchStart', p);
  }

  /** Moves to an offset (CSS px) from where the finger landed. */
  async offset(dx: number, dy: number): Promise<void> {
    if (!this.downAt) throw new Error('finger is up');
    await this.send('touchMove', { x: this.downAt.x + dx, y: this.downAt.y + dy });
  }

  async up(): Promise<void> {
    if (!this.downAt) return;
    this.downAt = null;
    await this.send('touchEnd', null);
  }
}

export function perfStats(page: Page): Promise<PerfStats> {
  return page.evaluate(() => (window as unknown as { __perf(): PerfStats }).__perf());
}

export function perfReset(page: Page): Promise<void> {
  return page.evaluate(() => (window as unknown as { __perf: { reset(): void } }).__perf.reset());
}
