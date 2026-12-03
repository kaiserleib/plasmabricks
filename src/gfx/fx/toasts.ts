import { measure } from '../font';
import { NEON, VOID, WHITE } from '../palette';
import type { Renderer, TextOpts } from '../renderer';

export const TOAST_TIME = 1.2;
const TOAST_IN = 0.1;
const TOAST_OUT = 0.15;
export const TOAST_QUEUE_MAX = 8;
/** In the top third of the 400 px playfield. */
export const TOAST_Y = 112;
const TOAST_H = 13;
const TEXT_OPTS: TextOpts = { font: 'ui', color: WHITE, align: 'center' };

/** One-line banners, one at a time; the rest wait in a short queue. */
export class Toasts {
  /** The line on screen ('' when none). */
  text = '';
  private w = 0;
  private t = 0;
  // Ring buffer, so a flood of toasts never grows or shifts an array.
  private readonly queue: string[] = new Array<string>(TOAST_QUEUE_MAX).fill('');
  private head = 0;
  private len = 0;

  get queued(): number {
    return this.len;
  }

  get visible(): boolean {
    return this.text !== '';
  }

  push(text: string): void {
    if (!text) return;
    if (this.len === TOAST_QUEUE_MAX) {
      // Under a flood, the oldest waiting message is the least relevant.
      this.head = (this.head + 1) % TOAST_QUEUE_MAX;
      this.len--;
    }
    this.queue[(this.head + this.len) % TOAST_QUEUE_MAX] = text;
    this.len++;
    if (!this.visible) this.next();
  }

  update(dt: number): void {
    if (this.visible) {
      this.t += dt;
      if (this.t >= TOAST_TIME) this.text = '';
    }
    if (!this.visible) this.next();
  }

  draw(r: Renderer, playfieldW: number): void {
    if (!this.visible) return;
    const cx = playfieldW / 2;
    // The bar wipes open from the center and shut again; the text shows while it is open.
    let k = 1;
    if (this.t < TOAST_IN) k = this.t / TOAST_IN;
    else if (this.t > TOAST_TIME - TOAST_OUT) k = (TOAST_TIME - this.t) / TOAST_OUT;
    const w = Math.round(this.w * k);
    if (w < 2) return;
    const x = Math.round(cx - w / 2);
    r.rect(x, TOAST_Y, w, TOAST_H, VOID.void);
    r.rect(x, TOAST_Y, w, 1, NEON.pink);
    r.rect(x, TOAST_Y + TOAST_H - 1, w, 1, NEON.cyan);
    if (k >= 1) r.text(this.text, cx, TOAST_Y + 3, TEXT_OPTS);
  }

  clear(): void {
    this.text = '';
    this.len = 0;
    this.head = 0;
  }

  private next(): void {
    if (this.len === 0) return;
    this.text = this.queue[this.head] as string;
    this.queue[this.head] = '';
    this.head = (this.head + 1) % TOAST_QUEUE_MAX;
    this.len--;
    this.w = measure(this.text, 'ui') + 16;
    this.t = 0;
  }
}
