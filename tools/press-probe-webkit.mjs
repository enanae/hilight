#!/usr/bin/env node
/**
 * The presses a reader makes most while reading, timed in WebKit (Safari's engine) at phone size with the well-used
 * reader and the full-size book (thread "Find what made the app slower today", 10 Dec 2026). For each press: the time
 * to the first frame that shows the result, the longest gap between two frames in the second after it, and the time
 * lost to slow frames in that second (each frame's time past 16.7 ms, added up). Run it on two builds to compare them.
 *
 *   node tools/press-probe-webkit.mjs --app http://127.0.0.1:4173/hilight/ [--rounds 6] [--engine webkit|chromium]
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
const rounds = Number(value('--rounds', '6'));
const files = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));

const browser = await playwright[engine].launch();
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: engine === 'chromium', deviceScaleFactor: 3, reducedMotion: 'no-preference' });
// Dictionaries and translation from the web are left out: both builds answer from what they have.
await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
const page = await context.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));

const HELPERS = () => {
  const h = {
    root: () => document.querySelector('.epub-scroller > div')?.shadowRoot ?? null,
    scroller: () => document.querySelector('.epub-scroller'),
    words: () => [...(h.root()?.querySelectorAll('.hl-word:not([data-cont])') ?? [])],
    rect: (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top };
    },
    popup: () => document.querySelector('.hl-popup[role="dialog"]:not(.leaving)'),
  };
  window.__h = h;
};

await page.goto(app);
await page.evaluate(HELPERS);
await page.locator('.start-back .backup-open-input').setInputFiles(files.fullProfile);
await page.getByRole('button', { name: 'Add from this backup' }).first().click({ timeout: 15_000 });
await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 30_000 });
await page.keyboard.press('Escape');
await sleep(500);
await page.getByRole('button', { name: 'Continue reading' }).first().click({ timeout: 10_000 });
await page.waitForFunction(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-word'), null, { timeout: 30_000 });
await page.evaluate(HELPERS);
await sleep(6000);

/** From the next pointerdown: first frame where `shows` holds, longest frame gap and slow-frame time for 1 s. */
async function arm(shows) {
  await page.evaluate((source) => {
    const shows = new Function(`return (${source})()`);
    const seen = { down: null, shown: null, gap: 0, lost: 0, done: false };
    window.__press = seen;
    addEventListener(
      'pointerdown',
      () => {
        seen.down = performance.now();
        let last = seen.down;
        const tick = () => {
          const now = performance.now();
          const gap = now - last;
          seen.gap = Math.max(seen.gap, gap);
          seen.lost += Math.max(0, gap - 16.7);
          last = now;
          if (seen.shown === null && shows()) seen.shown = now;
          if (now - seen.down > 1000) return void (seen.done = true);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { capture: true, once: true },
    );
  }, shows.toString());
  return async () => {
    await page.waitForFunction(() => window.__press.done, null, { timeout: 60_000 });
    return page.evaluate(() => ({ shown: window.__press.shown === null ? -1 : Math.round(window.__press.shown - window.__press.down), gap: Math.round(window.__press.gap), lost: Math.round(window.__press.lost) }));
  };
}

const results = new Map();
function note(name, r) {
  if (!results.has(name)) results.set(name, []);
  results.get(name).push(r);
  console.log(`  ${name}: shown ${r.shown} ms, longest frame ${r.gap} ms, slow-frame time ${r.lost} ms`);
}
async function timedTap(at, shows) {
  const done = await arm(shows);
  await page.touchscreen.tap(at.x, at.y);
  return done();
}
const button = (label) =>
  page.evaluate((label) => {
    const b = [...document.querySelectorAll('.hl-popup button')].find((b) => b.getAttribute('aria-label') === label && b.getBoundingClientRect().width > 0);
    return b ? window.__h.rect(b) : null;
  }, label);
async function closeAll() {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await sleep(200);
  }
  await sleep(500);
}

for (let k = 0; k < rounds; k++) {
  await closeAll();
  const word = await page.evaluate((k) => {
    const spans = window.__h.words().filter((s) => {
      const r = s.getBoundingClientRect();
      return s.dataset.word && r.top > 130 && r.top < 320 && r.width > 20;
    });
    const span = spans[(k * 7) % spans.length];
    return span ? window.__h.rect(span) : null;
  }, k);
  if (!word) continue;
  note('Tap a word, panel shows', await timedTap(word, () => (window.__h.popup()?.textContent.trim().length ?? 0) > 3));
  await sleep(1000);

  const level = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true' && b.getBoundingClientRect().width > 0);
    return b ? window.__h.rect(b) : null;
  });
  if (level) {
    await page.evaluate(() => (window.__was = window.__h.popup()?.textContent.slice(0, 80)));
    note('Level pressed (panel moves on)', await timedTap(level, () => window.__h.popup()?.textContent.slice(0, 80) !== window.__was));
    await sleep(1000);
  }

  if (!(await page.evaluate(() => window.__h.popup()))) {
    await page.touchscreen.tap(word.x, word.y);
    await sleep(1000);
  }
  const next = await button('Next word');
  if (next) {
    await page.evaluate(() => (window.__was = window.__h.popup()?.textContent.slice(0, 80)));
    note('Next word', await timedTap(next, () => window.__h.popup() && window.__h.popup().textContent.slice(0, 80) !== window.__was));
    await sleep(1000);
  }

  const open = await button('Open in Vocabulary');
  if (open) {
    note('Open in Vocabulary, word page shows', await timedTap(open, () => !!document.querySelector('#vocab-panel.open .vt-word') && document.querySelector('#vocab-panel.open .vt-word').getBoundingClientRect().width > 0));
    await sleep(1500);
  }
  await closeAll();

  // A finger swipe up the book.
  const done = await arm(() => true);
  const session = engine === 'chromium' ? await context.newCDPSession(page) : null;
  if (session) {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 187, y: 500 }] });
    for (let i = 1; i <= 10; i++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 187, y: 500 - i * 30 }] });
      await sleep(16);
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    // WebKit in Playwright has no touch moves: the wheel stands in for the finger's scroll.
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown')));
    await page.mouse.move(187, 500);
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(0, 30);
      await sleep(16);
    }
  }
  note('Scroll the book', await done());
  await sleep(800);
}

console.log('\nMEDIANS');
for (const [name, rs] of results) {
  const med = (key) => rs.map((r) => r[key]).sort((a, b) => a - b)[Math.floor(rs.length / 2)];
  console.log(`MEDIAN ${name}: shown ${med('shown')} ms, longest frame ${med('gap')} ms, slow-frame time ${med('lost')} ms (n=${rs.length})`);
}
await browser.close();
