import { NEON, WHITE } from '../palette';
import type { Renderer, TextOpts } from '../renderer';

export const POPUP_CAPACITY = 16;
const POPUP_TIME = 0.7;
const POPUP_RISE = 14;
const TEXT_OPTS: TextOpts = { font: 'small', color: WHITE, align: 'center' };

/** Pink at low combo, yellow from ×4, white-hot from ×8. */
export function popupColor(combo: number): string {
  return combo >= 8 ? WHITE : combo >= 4 ? NEON.yellow : NEON.pink;
}

interface Popup {
  x: number;
  y: number;
  t: number;
  text: string;
  color: string;
  active: boolean;
}

/** `+N` score numbers floating up from where the points were earned. */
export class ScorePopups {
  readonly items: Popup[] = [];

  constructor() {
    for (let i = 0; i < POPUP_CAPACITY; i++) {
      this.items.push({ x: 0, y: 0, t: 0, text: '', color: WHITE, active: false });
    }
  }

  get count(): number {
    let n = 0;
    for (let i = 0; i < this.items.length; i++) if ((this.items[i] as Popup).active) n++;
    return n;
  }

  spawn(x: number, y: number, value: number, combo: number): void {
    // When full, recycle the oldest so the newest score always shows.
    let slot: Popup | undefined;
    let oldest: Popup | undefined;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i] as Popup;
      if (!p.active) {
        slot = p;
        break;
      }
      if (!oldest || p.t > oldest.t) oldest = p;
    }
    slot ??= oldest;
    if (!slot) return;
    slot.x = x;
    slot.y = y;
    slot.t = 0;
    slot.text = `+${value}`;
    slot.color = popupColor(combo);
    slot.active = true;
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i] as Popup;
      if (!p.active) continue;
      p.t += dt;
      if (p.t >= POPUP_TIME) p.active = false;
    }
  }

  draw(r: Renderer, tick: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i] as Popup;
      if (!p.active) continue;
      const k = p.t / POPUP_TIME;
      if (k > 0.75 && (tick & 2) !== 0) continue;
      // Fast pop up, then hang.
      const rise = POPUP_RISE * (1 - (1 - k) * (1 - k));
      TEXT_OPTS.color = p.color;
      r.text(p.text, p.x, p.y - 3 - rise, TEXT_OPTS);
    }
  }

  clear(): void {
    for (let i = 0; i < this.items.length; i++) (this.items[i] as Popup).active = false;
  }
}
