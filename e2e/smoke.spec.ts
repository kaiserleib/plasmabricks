import { expect, test } from '@playwright/test';
import {
  collectErrors,
  Finger,
  pausePoint,
  probe,
  serve,
  tapItem,
  thumbPoint,
  waitForScene,
  type WorldProbe,
} from './helpers';

// Title → PLAY → serve → ten seconds on the floating stick → a brick breaks → pause
// and resume, all by touch. `?mute` keeps it silent, `?save=fresh` keeps it off the
// stored save, `?seed=` makes every run the same level-1 game.
const URL = '/?mute&save=fresh&seed=e2e';
const DRAG_MS = 10_000;

test('boots to the title without errors', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?mute');
  await waitForScene(page, 'TitleScene');
  expect(errors).toEqual([]);
});

test('title to play: stick, plasma, a broken brick, pause and resume', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(URL);
  await tapItem(page, 'TitleScene', 'play');
  await waitForScene(page, 'GameScene');

  const start = (await probe(page)) as WorldProbe;
  expect(start.phase).toBe('serve');
  expect(start.bricksBroken).toBe(0);
  expect(start.dye).toBe(0);

  await serve(page);
  const served = (await probe(page)) as WorldProbe;
  expect(served.balls).toBeGreaterThan(0);
  const servedAt = Date.now();

  // Left, right, then thumb up for the jet, over and over.
  const finger = await Finger.on(page);
  await finger.down(await thumbPoint(page));
  const moves: [number, number][] = [
    [-60, 0],
    [60, 0],
    [0, -60],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minEnergy = 1;
  let maxDye = 0;
  let jetted = false;
  for (let i = 0; Date.now() - servedAt < DRAG_MS; i++) {
    const [dx, dy] = moves[Math.floor(i / 8) % moves.length]!;
    await finger.offset(dx, dy);
    await page.waitForTimeout(100);
    const w = (await probe(page)) as WorldProbe;
    minX = Math.min(minX, w.paddleX);
    maxX = Math.max(maxX, w.paddleX);
    minEnergy = Math.min(minEnergy, w.energy);
    maxDye = Math.max(maxDye, w.dye);
    jetted ||= w.emit > 0;
  }
  await finger.up();

  expect(maxX - minX, 'paddle travel').toBeGreaterThan(60);
  expect(jetted, 'jet ran').toBe(true);
  expect(minEnergy, 'energy spent').toBeLessThan(0.9);
  expect(maxDye, 'dye in the fluid').toBeGreaterThan(1);

  // The served ball flies straight into the wall of bricks; a lost ball is served again.
  await expect
    .poll(
      async () => {
        const w = (await probe(page)) as WorldProbe;
        if (w.bricksBroken === 0 && w.phase === 'serve') await serve(page);
        return w.bricksBroken;
      },
      { timeout: Math.max(1000, 30_000 - (Date.now() - servedAt)), message: 'a brick broke' },
    )
    .toBeGreaterThan(0);

  // Pause from the HUD button: the sim stops. Resume: it runs again.
  const pause = await pausePoint(page);
  await page.touchscreen.tap(pause.x, pause.y);
  await waitForScene(page, 'PauseOverlay');
  const frozen = (await probe(page)) as WorldProbe;
  await page.waitForTimeout(400);
  expect(((await probe(page)) as WorldProbe).tick).toBe(frozen.tick);
  await tapItem(page, 'PauseOverlay', 'resume');
  await waitForScene(page, 'GameScene');
  await expect
    .poll(async () => ((await probe(page)) as WorldProbe).tick, { timeout: 5000 })
    .toBeGreaterThan(frozen.tick + 10);

  expect(errors).toEqual([]);
});
