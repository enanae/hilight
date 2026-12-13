#!/usr/bin/env node
/**
 * Reopen, then tap a word and press Next word again and again, in WebKit (Safari's engine) at phone size with the
 * well-used reader and the full-size book (thread "Fix lag when reopening the updated app", 13 Dec 2026: the page froze
 * for seconds at the first Next word after reopening). Prints each press's time to the next word in the panel and the
 * longest gap between frames meanwhile. WebKit cannot slow the processor: compare two builds on the same machine.
 *
 *   node tools/reopen-press-webkit.mjs --app http://127.0.0.1:4173/hilight/ [--steps 10] [--wait 2000] [--engine webkit]
 */
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeFullBook } from '../e2e/fixtures/full-book.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://127.0.0.1:4173/hilight/');
const engine = value('--engine', 'webkit');
const steps = Number(value('--steps', '10'));
const wait = Number(value('--wait', '2000'));
const files = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));

const browser = await playwright[engine].launch();
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: engine === 'chromium', deviceScaleFactor: 3 });
await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
await context.addInitScript(() => {
  const w = { gaps: [], last: 0 };
  window.__frames = w;
  const tick = (t) => {
    if (w.last) w.gaps.push({ t, gap: t - w.last });
    w.last = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const page = await context.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
const root = () => document.querySelector('.epub-scroller > div')?.shadowRoot;

await page.goto(app);
await page.locator('.start-back .backup-open-input').setInputFiles(files.fullProfile);
await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((e) => e.click(), null, { timeout: 15_000 });
await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 30_000 });
await page.keyboard.press('Escape');
await sleep(500);
await page.getByRole('button', { name: 'Continue reading' }).first().evaluate((e) => e.click(), null, { timeout: 10_000 });
await page.waitForFunction(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-word'), null, { timeout: 30_000 });
await sleep(8000);

const opened = Date.now();
await page.reload();
await page.waitForFunction(() => {
  const r = document.querySelector('.epub-scroller > div')?.shadowRoot;
  return [...(r?.querySelectorAll('.hl-word') ?? [])].some((s) => { const b = s.getBoundingClientRect(); return b.top > 0 && b.top < innerHeight; });
}, null, { timeout: 60_000 });
console.log(`reopened: words on screen after ${Date.now() - opened} ms`);
await sleep(wait);

const word = await page.evaluate(() => {
  const r = document.querySelector('.epub-scroller > div').shadowRoot;
  const span = [...r.querySelectorAll('.hl-word:not([data-cont])')].find((s) => { const b = s.getBoundingClientRect(); return b.top > 150 && b.top < 300 && (s.dataset.word ?? '').length > 3; });
  const b = span.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
});
const shown = () => page.evaluate(() => document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word')?.textContent ?? null);
async function timed(act, before) {
  const t0 = await page.evaluate(() => performance.now());
  await act();
  await page.waitForFunction((b) => (document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word')?.textContent ?? null) !== b, before, { timeout: 60_000, polling: 'raf' });
  return page.evaluate((t0) => ({ ms: Math.round(performance.now() - t0), gap: Math.round(Math.max(0, ...window.__frames.gaps.filter((g) => g.t >= t0).map((g) => g.gap))) }), t0);
}
const rows = [];
rows.push(['tap', await timed(() => page.touchscreen.tap(word.x, word.y), null)]);
for (let i = 0; i < steps; i++) {
  await sleep(700);
  const before = await shown();
  const next = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.hl-popup button')].find((b) => /Next word/.test(b.textContent) && b.getBoundingClientRect().width > 0);
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  rows.push([`next ${i + 1} (${before?.slice(0, 14)})`, await timed(() => page.touchscreen.tap(next.x, next.y), before)]);
}
for (const [name, r] of rows) console.log(`  ${name.padEnd(26)} ${String(r.ms).padStart(6)} ms   longest frame ${r.gap} ms`);
const ms = rows.slice(1).map(([, r]) => r.ms).sort((a, b) => a - b);
console.log(`RESULT ${engine}: next word median ${ms[Math.floor(ms.length / 2)]} ms, worst ${ms.at(-1)} ms, longest frame ${Math.max(...rows.map(([, r]) => r.gap))} ms`);
await browser.close();
