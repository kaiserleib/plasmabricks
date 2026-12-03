import { expect, test } from '@playwright/test';
import {
  collectErrors,
  Finger,
  perfReset,
  perfStats,
  probe,
  serve,
  thumbPoint,
  waitForScene,
  type WorldProbe,
} from './helpers';

// Level 1 with the jet held for 20 s. What is measured is the game's own JavaScript,
// read from the dev-only `window.__perf`: the cost of a sim tick and of a render pass
// (present included). Their sum is what one frame costs on a 60 Hz display, and that
// is what the 8 ms budget is checked against.
//
// Headless Chromium has no GPU: its software compositor shows 8 to 20 frames a second
// at phone DPR while the page sits ~80% idle, so each frame it does show runs three
// to five catch-up ticks. The frame rate is therefore not asserted, and the raw
// per-shown-frame average is printed but not asserted either (it measures the
// compositor's pace). The worst shown frame, catch-up ticks and all, must still stay
// under 50 ms. See tickets/T20-e2e-perf.md for the measured numbers.
const URL = '/?mute&save=fresh&seed=perf&level=1&perf';
const RUN_MS = 20_000;
const WARMUP_MS = 1000;
const FRAME_60HZ_MS = 8;
const MAX_FRAME_MS = 50;

// Timing on a shared machine: one stall from another process shouldn't fail the suite.
test.describe.configure({ retries: 2 });

test('level 1 under a scripted jet stays inside the frame budget', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.goto(URL);
  await waitForScene(page, 'GameScene');
  await serve(page);

  // Thumb up and weaving, so the jet sweeps the field; let go now and then to recharge.
  const finger = await Finger.on(page);
  const thumb = await thumbPoint(page);
  await finger.down(thumb);
  await finger.offset(0, -60);
  await page.waitForTimeout(WARMUP_MS);
  await perfReset(page);

  const t0 = Date.now();
  let jetTicks = 0;
  let samples = 0;
  let peakParticles = 0;
  for (let i = 0; Date.now() - t0 < RUN_MS; i++) {
    const w = (await probe(page)) as WorldProbe;
    if (w.phase === 'serve') {
      await finger.up();
      await serve(page);
    }
    if (!finger.isDown) await finger.down(thumb);
    const phase = i % 20;
    await finger.offset(phase < 8 ? -30 : phase < 16 ? 30 : 0, phase < 18 ? -60 : 0);
    await page.waitForTimeout(100);
    samples++;
    if (w.emit > 0) jetTicks++;
    peakParticles = Math.max(peakParticles, (await perfStats(page)).particles);
  }
  const s = await perfStats(page);
  await finger.up();

  const r = s.run;
  const frame60 = r.sim + r.render;
  console.log(
    `perf [${test.info().project.name}] ` +
      `60 Hz frame ${frame60.toFixed(2)} ms ` +
      `(sim ${r.sim.toFixed(2)} ms/tick + render ${r.render.toFixed(2)} ms/frame); ` +
      `shown frames: ${r.frames} with ${r.ticks} ticks, avg ${r.frame.toFixed(2)} ms, ` +
      `max ${r.frameMax.toFixed(1)} ms, ${r.slowFrames} over ${MAX_FRAME_MS} ms; ` +
      `longest gap between frames ${r.intervalMax.toFixed(0)} ms; ` +
      `jet on in ${Math.round((100 * jetTicks) / samples)}% of samples, ` +
      `peak particles ${peakParticles}`,
  );

  expect(errors).toEqual([]);
  expect(r.frames, 'frames measured').toBeGreaterThan(100);
  expect(jetTicks / samples, 'the jet was running').toBeGreaterThan(0.3);
  expect(frame60, 'sim tick + render pass, ms').toBeLessThan(FRAME_60HZ_MS);
  expect(r.frameMax, 'worst frame after warm-up, ms').toBeLessThan(MAX_FRAME_MS);
});
