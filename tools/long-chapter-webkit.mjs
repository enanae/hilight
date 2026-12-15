#!/usr/bin/env node
/**
 * Long chapters timed in Safari's own engine, for a Mac (thread "Speed up long chapters and laptop hover", 8 Dec 2026).
 * The cloud has only Chrome, which can take Safari's steps (e2e/long-chapter-probe.e2e.mjs) but not draw as Safari
 * does. This opens the full-size book (e2e/fixtures/full-book.mjs) for the well-used reader in WebKit at phone and
 * laptop size, and prints one line per case: the book reopened at its place, scrolling back up from there, the next
 * chapter (8,400 words) from Contents, scrolling back up after a jump far down. Times are ms from the press or the
 * reload; a jump is how far the text moved beyond the scroll in one step (it should be 0).
 *
 *   npm install --no-save playwright && npx playwright install webkit
 *   npm run build && npx vite preview --port 4173 &
 *   node tools/long-chapter-webkit.mjs --app http://localhost:4173/hilight/ [--engine webkit|chromium] [--only phone|laptop]
 *
 * WebKit cannot slow its processor: a phone's own speed needs the iPhone (Safari's Web Inspector, Timelines).
 */
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { FULL_CHAPTERS, READER_PLACE, writeFullBook } from '../e2e/fixtures/full-book.mjs';
import { RELOAD_WATCH, jumpsScrollingUp, summedUp } from '../e2e/lib/late-layout.mjs';
import { PAGE_HELPERS } from '../e2e/lib/page.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://localhost:4173/hilight/');
const engine = value('--engine', 'webkit');
const only = value('--only', null);
const files = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));
const chapter = FULL_CHAPTERS[READER_PLACE.chapter].title;
const nextChapter = FULL_CHAPTERS[READER_PLACE.chapter + 1].title;

const browser = await playwright[engine].launch();

/** A Playwright page with the evaluate and waitFor that the e2e helpers use. */
function adapt(page) {
  return {
    evaluate: (fn) => page.evaluate(fn),
    waitFor: (fn, { timeout = 30_000 } = {}) => page.waitForFunction(fn, undefined, { timeout, polling: 100 }),
  };
}

async function openFullReader(viewport, mobile) {
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile && engine === 'chromium', deviceScaleFactor: mobile ? 3 : 2 });
  await context.addInitScript(PAGE_HELPERS);
  await context.addInitScript(`try { localStorage.setItem('hilight-title-page', 'off'); localStorage.setItem('hilight-first-hint', 'seen'); } catch {}`);
  const page = await context.newPage();
  await page.goto(app);
  await page.setInputFiles('.start-back .backup-open-input', files.fullProfile);
  await page.getByRole('button', { name: 'Add from this backup' }).first().click({ timeout: 15_000 });
  await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), undefined, { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await sleep(600);
  await page.getByRole('button', { name: 'Continue reading' }).first().click({ timeout: 10_000 });
  await page.waitForFunction((title) => document.querySelector('#footline')?.textContent.includes(title), chapter, { timeout: 60_000 });
  await page.waitForFunction(() => !window.__e2e.busy(), undefined, { timeout: 60_000 });
  await sleep(1500);
  return { context, page };
}

async function settleDone(page) {
  await page.waitForFunction(() => window.__long?.done !== null && window.__long?.done !== undefined, undefined, { timeout: 120_000, polling: 200 });
  await sleep(400);
  return page.evaluate(summedUp);
}

async function run(size, viewport, mobile) {
  const { context, page } = await openFullReader(viewport, mobile);
  const print = (what, row) => console.log(JSON.stringify({ engine, size, what, ...row }));

  await context.addInitScript(RELOAD_WATCH);
  await page.reload();
  print('reload at the place', await settleDone(page));
  await sleep(1000);
  print('scroll up from the place', await jumpsScrollingUp(adapt(page), 12));

  await page.locator('#footline').getByRole('button', { name: /^(Menu|Desk)$/ }).first().click();
  await page.locator('#desk').getByRole('button', { name: 'Contents', exact: true }).first().click();
  await page.waitForSelector('#toc-panel.open');
  await sleep(800);
  await page.evaluate((title) => {
    const w = { frames: [], loaf: [], start: null, firstWords: null, done: null, obs: { disconnect() {} } };
    window.__long = w;
    const onScreen = () => {
      const root = window.__e2e.root();
      const box = document.querySelector('.epub-scroller')?.getBoundingClientRect();
      if (!root || !box || box.height === 0 || !document.querySelector('#footline')?.textContent.includes(title)) return false;
      const hit = root.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return !!hit && root.contains(hit) && (hit.textContent ?? '').trim().length > 0;
    };
    const tick = (t) => {
      w.frames.push(t);
      if (w.firstWords === null && onScreen()) w.firstWords = t - w.start;
      if (w.firstWords !== null && w.done === null && !window.__e2e.busy()) w.done = t - w.start;
      if (w.done === null || t - w.start < w.done + 300) requestAnimationFrame(tick);
    };
    addEventListener('click', () => { w.start = performance.now(); requestAnimationFrame(tick); }, { capture: true, once: true });
  }, nextChapter);
  await page.locator('#toc-panel').getByRole('button', { name: nextChapter }).first().click();
  print('next chapter from Contents', await settleDone(page));
  if (await page.locator('#toc-panel.open').count()) await page.locator('#footline').getByRole('button', { name: 'Close' }).first().click().catch(() => {});
  await sleep(1000);

  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop += 8 * s.clientHeight;
  });
  await sleep(800);
  print('scroll up after a jump 8 screens down', await jumpsScrollingUp(adapt(page), 30));
  await context.close();
}

for (const [size, viewport, mobile] of [
  ['phone', { width: 390, height: 844 }, true],
  ['laptop', { width: 1440, height: 900 }, false],
]) {
  if (!only || only === size) await run(size, viewport, mobile);
}
await browser.close();
