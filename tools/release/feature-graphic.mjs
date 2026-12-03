// Composes the Play Store feature graphic (1024×500) and the 512 px store icon.
// Run after tools/release/screenshots.mjs:  node tools/release/feature-graphic.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Inlined: a page made with setContent may not load file: URLs.
const shot = (name) =>
  `data:image/png;base64,${readFileSync(new URL(`../../store/screenshots/android/${name}.png`, import.meta.url)).toString('base64')}`;
const out = new URL('../../store/screenshots/feature-graphic.png', import.meta.url).pathname;
const html = `<!doctype html><style>
  * { margin: 0; image-rendering: pixelated; }
  body { width: 1024px; height: 500px; overflow: hidden; background: #0d0221; position: relative; }
  /* The top of the title screen (sky, plasma, logo) at one scale, fading out to the right. */
  .bg { position: absolute; inset: 0; background: url(${shot('8-title')}) -66px -3px / 691px auto no-repeat; }
  .fade { position: absolute; inset: 0; background: linear-gradient(90deg, transparent 480px, #0d0221 625px); }
  .phone { position: absolute; width: 214px; height: 380px; border: 4px solid #5b2a9d; border-radius: 14px;
           background-size: cover; box-shadow: 0 10px 0 #05010f; }
  .a { left: 570px; top: 78px; transform: rotate(-5deg); background-image: url(${shot('1-sunset-strip')}); }
  .b { left: 772px; top: 46px; transform: rotate(4deg); background-image: url(${shot('3-laser-bazaar')}); }
</style><div class="bg"></div><div class="fade"></div><div class="phone a"></div><div class="phone b"></div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 500 } });
await page.setContent(html);
await page.waitForTimeout(500);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
