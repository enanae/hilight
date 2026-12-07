/**
 * Makes docs/readme/social-preview.png (1280 × 640), the picture GitHub shows for the repository when its link is
 * shared (Settings > General > Social preview; GitHub offers no API for it, so it is uploaded by hand).
 * Left: the icon, the name and one line in the app's own marks. Right: two phone pictures from tools/readme-media.mjs
 * (a word's definition open, light; the same page, dark), so run that first.
 *
 * Run: node tools/social-preview.mjs  (needs ffmpeg)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
// The machine's own Playwright, as the browser tests use it (e2e/simulated-reader-setups.mjs).
const { chromium } = require('playwright');

const ROOT = new URL('..', import.meta.url).pathname;
const README = join(ROOT, 'docs/readme');
const dataUri = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;

// The light phone: the marking GIF at the moment the second word's definition is open.
const cardFrame = join(mkdtempSync(join(tmpdir(), 'hilight-preview-')), 'card.png');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', '3.2', '-i', join(README, 'marking.gif'), '-frames:v', '1', cardFrame]);

const literata = dataUri(require.resolve('@fontsource-variable/literata/files/literata-latin-opsz-normal.woff2'), 'font/woff2');
const html = `<!DOCTYPE html><html><head><style>
  @font-face { font-family: Literata; src: url(${literata}) format('woff2'); font-weight: 200 900; }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1280px; height: 640px; background: #141416; color: #dedad2; font-family: -apple-system, 'Inter', 'Segoe UI', sans-serif;
         display: flex; align-items: center; overflow: hidden; }
  .words { padding-left: 88px; width: 640px; }
  .icon { width: 104px; height: 104px; border-radius: 24px; display: block; }
  h1 { font-family: Literata; font-weight: 700; font-size: 92px; letter-spacing: -1px; margin: 28px 0 18px; }
  .line { font-family: Literata; font-size: 34px; line-height: 1.45; }
  .unknown { text-decoration: underline; text-decoration-color: #8d7fd6; text-decoration-thickness: 3px; text-underline-offset: 7px; }
  .learning { background: #6a5420; padding: 0 4px; border-radius: 3px; }
  .small { margin-top: 30px; font-size: 22px; color: #9b978f; }
  .phones { position: relative; width: 640px; height: 640px; }
  .phone { position: absolute; width: 268px; border-radius: 26px; box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55); }
  .front { left: 36px; top: 76px; }
  .back { left: 330px; top: 40px; border: 1.5px solid #34343a; }
</style></head><body>
  <div class="words">
    <img class="icon" src="${dataUri(join(ROOT, 'public/icon.svg'), 'image/svg+xml')}" alt="" />
    <h1>HiLight</h1>
    <p class="line">Read books in the <span class="learning">language</span><br />you are <span class="unknown">learning</span></p>
    <p class="small">Free · no account · works offline</p>
  </div>
  <div class="phones">
    <img class="phone back" src="${dataUri(join(README, 'dark.png'), 'image/png')}" alt="" />
    <img class="phone front" src="${dataUri(cardFrame, 'image/png')}" alt="" />
  </div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(README, 'social-preview.png') });
await browser.close();
console.log(`Wrote ${join(README, 'social-preview.png')}`);
