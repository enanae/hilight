#!/usr/bin/env node
/**
 * The chapter end of a short chapter in Safari's own engine, for a Mac (thread "Fix the chapter end in short chapters",
 * 11 Dec 2026): Ane's iPhone drew "Your words and what's next" as a tall pill that Chrome draws 48 px high.
 *
 *   npm install --no-save playwright && npx playwright install webkit
 *   npm run build && npx vite preview --port 4173 &
 *   node tools/chapter-end-webkit.mjs --app http://localhost:4173/hilight/ [--engine webkit|chromium] [--out <dir>]
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { PAGE_HELPERS } from '../e2e/lib/page.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://localhost:4173/hilight/');
const engine = value('--engine', 'webkit');
const out = value('--out', '/tmp');
// CSS laid into the book's shadow root before the end is measured, to try a fix (--css '<rules>' --label <name>).
const css = value('--css', '');
const label = value('--label', 'as-is');
const book = resolve('public/starters/nb.epub');

const browser = await playwright[engine].launch();
for (const [size, viewport, mobile] of [
  ['phone', { width: 393, height: 852 }, true],
  ['phone-320', { width: 320, height: 640 }, true],
  ['laptop', { width: 1280, height: 800 }, false],
]) {
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile && engine === 'chromium', deviceScaleFactor: 2 });
  await context.addInitScript(PAGE_HELPERS);
  await context.addInitScript(`try { localStorage.setItem('hilight-chapter-end-seen', 'elsewhere'); localStorage.setItem('hilight-theme', 'dark'); localStorage.setItem('hilight-title-page', 'off'); localStorage.setItem('hilight-first-hint', 'seen'); } catch {}`);
  const page = await context.newPage();
  await page.goto(app);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', book);
  await page.waitForFunction(() => window.__e2e && !window.__e2e.busy() && window.__e2e.words().length > 0, undefined, { timeout: 60_000 });
  await sleep(800);
  // The book's first-opening page (before-page), when it shows.
  const close = page.locator('dialog.before-page .frame-close');
  if (await close.count()) await close.first().click();
  await sleep(500);
  await page.locator('#footline').getByRole('button', { name: /^(Menu|Desk)$/ }).first().click();
  await page.locator('#desk').getByRole('button', { name: 'Contents', exact: true }).first().click();
  await page.waitForSelector('#toc-panel.open');
  await sleep(600);
  await page.locator('#toc-panel .toc-link', { hasText: 'telle dyr' }).first().click();
  await sleep(2000);
  if (css) {
    await page.evaluate((rules) => {
      const style = document.createElement('style');
      style.textContent = rules;
      window.__e2e.root().append(style);
    }, css);
  }
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await sleep(1500);
  await page.screenshot({ path: `${out}/chapter-end-${engine}-${label}-${size}.png` });
  const facts = await page.evaluate(() => {
    const root = window.__e2e.root();
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { cls: el.className, top: Math.round(r.top), h: Math.round(r.height), display: cs.display, minH: cs.minHeight, height: cs.height, flex: cs.flex, alignSelf: cs.alignSelf };
    };
    const toggle = root.querySelector('.hl-end-toggle');
    const chain = [];
    for (let el = toggle; el; el = el.parentElement) chain.push(box(el));
    const host = window.__e2e.host();
    const s = window.__e2e.scroller();
    return { chain, host: box(host), hostDisplay: host && getComputedStyle(host).display, kids: [...root.children].map(box), go: box(root.querySelector('.hl-end-banner')), scroller: { h: s.clientHeight, sh: s.scrollHeight, top: s.scrollTop } };
  });
  console.log(JSON.stringify({ engine, label, size, ...facts }, null, 1));
  await context.close();
}
await browser.close();
