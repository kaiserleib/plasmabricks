/**
 * Share of wall time spent in the game's own JavaScript (ticks + render) above which
 * the device is struggling: at 60 Hz this is 11 ms of work in a 16.7 ms frame.
 */
export const AUTO_LOAD = 0.65;
/** How long the load must stay that high before the plasma drops to low. */
export const AUTO_HOLD_MS = 2000;
const WINDOW_MS = 500;

/**
 * Decides when `plasmaQuality: 'auto'` should fall back to low: the frame work,
 * summed over half-second windows, has eaten most of the time for two seconds
 * running. It is a share of time, not a cost per frame, because a display that shows
 * fewer frames (30 Hz power saving, a throttled tab, a slow compositor) runs more
 * ticks in each one without the device being any slower. One way only: flipping back
 * would flicker.
 */
export class AutoQuality {
  low = false;
  private windowStart = -1;
  private workMs = 0;
  private overMs = 0;

  /** Call once per display frame. Returns true on the frame it decides to go low. */
  record(workMs: number, nowMs: number): boolean {
    if (this.low) return false;
    if (this.windowStart < 0) {
      // Work before the first timestamp belongs to no window.
      this.windowStart = nowMs;
      return false;
    }
    this.workMs += workMs;
    const elapsed = nowMs - this.windowStart;
    if (elapsed < WINDOW_MS) return false;
    // A gap (tab hidden, pause) says nothing about the device: start over.
    const stale = elapsed > WINDOW_MS * 4;
    this.overMs = !stale && this.workMs > AUTO_LOAD * elapsed ? this.overMs + elapsed : 0;
    this.windowStart = nowMs;
    this.workMs = 0;
    if (this.overMs < AUTO_HOLD_MS) return false;
    this.low = true;
    return true;
  }
}
