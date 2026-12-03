// Store screenshots from the dev server: `npx vite --port 5134` then
// `node tools/release/screenshots.mjs [outDir]`. Dev flags (?level, ?save) and the
// `window.__scene` hooks only exist in dev builds, which is why this doesn't run against `dist/`.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import process from 'node:process';

const BASE = process.env.SHOT_URL ?? 'http://localhost:5134';
const OUT = process.argv[2] ?? 'store/screenshots';

// App Store 6.9" (1290x2796) and Play phone (1080x1920; Play rejects anything taller than 2:1).
const SIZES = {
  ios: { width: 430, height: 932 },
  android: { width: 360, height: 640 },
  // App Store 13" iPad (2048x2732).
  ipad: { width: 1024, height: 1366, scale: 2 },
};

/** [name, query, seconds of play (levels) or menu item to tap on the title] */
const SHOTS = [
  ['1-sunset-strip', 'level=2&save=all&seed=shot1', 9],
  ['2-chrome-lagoon', 'level=7&save=all&seed=shot2', 10],
  ['3-laser-bazaar', 'level=13&save=all&seed=shot3', 10],
  ['4-sunspot-core', 'level=5&save=all&seed=shot4', 9],
  ['5-midnight-mainframe', 'level=18&save=all&seed=shot5', 10],
  ['6-strobe-core', 'level=15&save=all&seed=shot6', 9],
  ['7-levels', 'save=all', 'levels'],
  ['8-title', 'save=fresh', null],
];

/** One step of a simple player: stay under the lowest ball and jet when it comes down. */
function steer() {
  const w = window.__scene?.world();
  if (!w) return null;
  let ball = null;
  for (let i = 0; i < w.balls.count; i++) {
    const b = w.balls.items[i];
    if (!ball || b.y > ball.y) ball = b;
  }
  return {
    phase: w.phase,
    dx: ball ? ball.x - w.paddle.x : 0,
    falling: !!ball && ball.vy > 0 && ball.y > 200,
    energy: w.paddle.energy,
    dye: w.paddle.emit,
  };
}

async function play(page, seconds) {
  const held = new Set();
  const hold = async (key, on) => {
    if (on === held.has(key)) return;
    if (on) {
      held.add(key);
      await page.keyboard.down(key);
    } else {
      held.delete(key);
      await page.keyboard.up(key);
    }
  };
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const s = await page.evaluate(steer);
    if (s?.phase === 'serve') await page.keyboard.press('Space');
    const dx = s?.dx ?? 0;
    await hold('ArrowLeft', dx < -5);
    await hold('ArrowRight', dx > 5);
    // Keep the jet running most of the time so the shot is full of plasma.
    await hold('ArrowUp', !!s && (s.falling || s.energy > 0.45));
    await page.waitForTimeout(30);
  }
  // Shot taken with the keys still down: the jet is on in the picture.
}

async function tapItem(page, id) {
  const at = await page.evaluate(
    (id) => window.__scene.items().find((i) => i.id === id) ?? null,
    id,
  );
  if (!at) throw new Error(`no menu item "${id}"`);
  await page.touchscreen.tap(at.cssX, at.cssY);
}

const browser = await chromium.launch();
for (const [platform, { scale = 3, ...viewport }] of Object.entries(SIZES)) {
  // SHOT_PLATFORM=ipad retakes one platform's set.
  if (process.env.SHOT_PLATFORM && platform !== process.env.SHOT_PLATFORM) continue;
  mkdirSync(`${OUT}/${platform}`, { recursive: true });
  for (const [name, query, action] of SHOTS) {
    // SHOT_ONLY=title retakes just the shots whose name contains it.
    if (process.env.SHOT_ONLY && !name.includes(process.env.SHOT_ONLY)) continue;
    const ctx = await browser.newContext({
      viewport,
      deviceScaleFactor: scale,
      hasTouch: true,
      isMobile: true,
    });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?mute&${query}`);
    await page.waitForFunction(() => !!window.__scene?.name());
    await page.waitForTimeout(1200);
    if (typeof action === 'number') await play(page, action);
    else if (action) {
      await tapItem(page, action);
      await page.waitForTimeout(1200);
    } else await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${platform}/${name}.png` });
    console.log(platform, name);
    await ctx.close();
  }
}
await browser.close();
