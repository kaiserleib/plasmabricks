import { describe, expect, it } from 'vitest';
import { AUTO_LOAD, AutoQuality } from './autoQuality';
import { parseFlags } from './flags';
import { DebugOverlay } from './overlay';

/** Frame work that is exactly the limit on a 60 Hz display, ms. */
const SLOW = (AUTO_LOAD * 1000) / 60;

/** Feeds `seconds` of 60 Hz frames costing `ms` each; returns whether it ever fired. */
function feed(a: AutoQuality, ms: number, seconds: number, from = 0): boolean {
  let fired = false;
  for (let i = 0; i <= seconds * 60; i++) fired = a.record(ms, from + (i * 1000) / 60) || fired;
  return fired;
}

describe('AutoQuality', () => {
  it('stays high while frames are cheap', () => {
    const a = new AutoQuality();
    expect(feed(a, SLOW - 3, 30)).toBe(false);
    expect(a.low).toBe(false);
  });

  it('goes low after two seconds over budget, once', () => {
    const a = new AutoQuality();
    expect(feed(a, SLOW + 3, 1.2)).toBe(false);
    expect(feed(a, SLOW + 3, 1.5, 1200)).toBe(true);
    expect(a.low).toBe(true);
    expect(feed(a, SLOW + 3, 5, 3000)).toBe(false);
  });

  it('a slow second between fast ones does not count', () => {
    const a = new AutoQuality();
    let t = 0;
    for (let i = 0; i < 10; i++) {
      expect(feed(a, SLOW + 5, 1, t)).toBe(false);
      t += 1000;
      feed(a, 2, 1, t);
      t += 1000;
    }
    expect(a.low).toBe(false);
  });

  it('several ticks per frame on a slow display is not a slow device', () => {
    const a = new AutoQuality();
    // 15 frames a second, each running four 2 ms ticks and a 2 ms render.
    let fired = false;
    for (let i = 0; i < 150; i++) fired = a.record(10, (i * 1000) / 15) || fired;
    expect(fired).toBe(false);
  });

  it('ignores the gap of a pause', () => {
    const a = new AutoQuality();
    feed(a, SLOW + 3, 1.6);
    expect(feed(a, SLOW + 3, 0.3, 60_000)).toBe(false);
    expect(a.low).toBe(false);
  });
});

describe('DebugOverlay', () => {
  it('reports a window and the running total', () => {
    const o = new DebugOverlay();
    let now = 0;
    // 100 frames at 60 Hz, one 2 ms tick and a 3 ms render each; one catch-up frame of 3 ticks.
    for (let i = 0; i < 100; i++) {
      o.recordTick(2);
      if (i === 10) {
        o.recordTick(30);
        o.recordTick(30);
      }
      o.recordFrame(3, now);
      now += 1000 / 60;
    }
    const s = o.stats();
    expect(s.fps).toBeGreaterThan(59);
    expect(s.fps).toBeLessThan(62);
    expect(s.simMax).toBe(30);
    expect(s.render).toBeCloseTo(3);
    expect(s.frameMax).toBe(65);
    expect(s.run.frames).toBe(100);
    expect(s.run.ticks).toBe(102);
    expect(s.run.slowFrames).toBe(1);
    expect(s.run.frame).toBeCloseTo((100 * 5 + 60) / 100);
    o.reset();
    expect(o.stats().run.frames).toBe(0);
  });
});

describe('flags', () => {
  it('?debug implies ?perf; neither works outside dev', () => {
    expect(parseFlags('?debug', true).perf).toBe(true);
    expect(parseFlags('?perf', true)).toMatchObject({ perf: true, debug: false });
    expect(parseFlags('?perf&debug', false)).toMatchObject({ perf: false, debug: false });
  });

  it('demo mode comes from the build, or from ?demo in dev', () => {
    expect(parseFlags('', true).demo).toBe(false);
    expect(parseFlags('?demo', true).demo).toBe(true);
    expect(parseFlags('?demo', false).demo).toBe(false);
    // A web build made with VITE_WEB_DEMO=1 ships as the demo.
    expect(parseFlags('', false, true).demo).toBe(true);
  });
});
