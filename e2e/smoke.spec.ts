import { expect, test } from '@playwright/test';

test('boots to the first scene without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?mute');
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __scene?: { name(): string } }).__scene?.name()),
    )
    .toBe('TitleScene');
  expect(errors).toEqual([]);
});
