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
  ['phone-tall', { width: 393, height: 1150 }, true],
]) {
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile && engine === 'chromium', deviceScaleFactor: 2 });
  await context.addInitScript(PAGE_HELPERS);
  await context.addInitScript(`try { localStorage.setItem('hilight-chapter-end-seen', 'elsewhere'); localStorage.setItem('hilight-theme', 'dark'); localStorage.setItem('hilight-text-size', '16'); localStorage.setItem('hilight-title-page', 'off'); localStorage.setItem('hilight-first-hint', 'seen'); } catch {}`);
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
  const measure = (step) =>
    page.evaluate((step) => {
      const root = window.__e2e.root();
      const h = (sel) => {
        const el = root.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().height) : null;
      };
      const s = window.__e2e.scroller();
      const go = root.querySelector('.hl-end-banner');
      return {
        step,
        toggle: h('.hl-end-toggle'),
        text: root.querySelector('.hl-end-toggle')?.textContent,
        band: h('.hl-end-band'),
        end: h('.hl-chapter-end'),
        row: h('.hl-chapter-end-row'),
        host: Math.round(window.__e2e.host().getBoundingClientRect().height),
        belowGo: go ? Math.round(window.__e2e.host().getBoundingClientRect().bottom - go.getBoundingClientRect().bottom) : null,
        scroller: { h: s.clientHeight, sh: s.scrollHeight, top: Math.round(s.scrollTop) },
      };
    }, step);
  const report = async (step) => {
    const facts = await measure(step);
    console.log(JSON.stringify({ engine, label, size, ...facts }));
    await page.screenshot({ path: `${out}/chapter-end-${engine}-${label}-${size}-${step}.png` });
  };
  await report('closed');
  const toggle = () =>
    page.evaluate(() => {
      const t = window.__e2e.root().querySelector('.hl-end-toggle');
      t.scrollIntoView({ block: 'center' });
      t.click();
    });
  await toggle();
  await sleep(1200);
  await report('opened');
  await toggle();
  await sleep(1200);
  await report('hidden-again');
  // The row laid out at no width (as while a section loads or a panel narrows the column), then at its own again.
  await page.evaluate(() => {
    const row = window.__e2e.root().querySelector('.hl-chapter-end-row');
    row.style.width = '1px';
    void row.offsetHeight;
    row.style.width = '';
  });
  await sleep(800);
  await report('after-narrow');
  await context.close();
}
await browser.close();
