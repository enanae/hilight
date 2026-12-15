#!/usr/bin/env node
/**
 * Drags measured in a real browser engine with real painting (thread "Find why dragging feels laggy", 8 Dec 2026).
 * The cloud's headless Chrome paints in software, so its numbers for painting say little; run this on a Mac. It opens
 * the test books' 30,000-word chapter in WebKit (Safari's engine) or Chrome, does each drag with the mouse, one move
 * every 16 ms, and prints the gaps between the frames drawn meanwhile: a smooth drag draws a frame every 16.7 ms.
 *
 *   npm install --no-save playwright && npx playwright install webkit chromium
 *   npm run build && npx vite preview --port 4173 &
 *   node tools/drag-probe-webkit.mjs --app http://localhost:4173/hilight/ [--engine webkit|chromium] [--slower 4]
 *
 * --slower (Chrome only) slows the processor as e2e/drag-probe.e2e.mjs does, to stand in for a phone.
 */
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeBooks } from '../e2e/fixtures/books.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://localhost:4173/hilight/');
const engine = value('--engine', 'webkit');
const slower = Number(value('--slower', '1'));
/** --only laptop|phone: one of the two parts. */
const only = value('--only', null);
const books = writeBooks(mkdtempSync(join(tmpdir(), 'hilight-books-')));

const browser = await playwright[engine].launch();
const results = [];

async function openLongChapter(viewport, mobile) {
  // WebKit as a phone refuses the mouse wheel, which scrolls the book here: its phone-size page has touch, not the mobile flag.
  const context = await browser.newContext({ viewport, hasTouch: mobile, isMobile: mobile && engine === 'chromium', deviceScaleFactor: mobile ? 3 : 2 });
  const page = await context.newPage();
  await page.goto(app);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', books.large);
  await page.waitForSelector('#footline', { timeout: 30_000 });
  await sleep(1500);
  await openPlace(page, 'Contents');
  await page.locator('#toc-panel').getByRole('button', { name: 'La parte larga' }).first().click();
  await sleep(4000);
  await page.keyboard.press('Escape').catch(() => {});
  if (await page.locator('#toc-panel.open').count()) await closeFromFootline(page);
  // The rest of the chapter is marked in the background: wait for it to end.
  await sleep(8000);
  if (slower > 1 && engine === 'chromium') {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: slower });
  }
  return page;
}

async function closeFromFootline(page) {
  await page.locator('#footline').getByRole('button', { name: 'Close' }).first().click().catch(() => {});
  await sleep(600);
}

/** Close whatever a first visit puts over the book (a question, an invitation). */
async function dismiss(page) {
  for (let i = 0; i < 3; i++) {
    const close = page.locator('dialog[open] .frame-close').first();
    if (!(await close.count())) return;
    await close.click().catch(() => {});
    await sleep(600);
  }
}

async function openPlace(page, name) {
  await dismiss(page);
  if ((await page.locator('#footline .footline-row[aria-label="Close"]').count()) > 0) await closeFromFootline(page);
  await page.locator('#footline').getByRole('button', { name: /^(Menu|Desk)$/ }).first().click();
  await page.locator('#desk').getByRole('button', { name, exact: true }).first().click();
  await sleep(1200);
}

/** The gaps between frames drawn while `drag` runs. */
async function frames(page, drag) {
  await page.evaluate(() => {
    const w = { frames: [], on: true, down: null, up: null };
    window.__frames = w;
    addEventListener('pointerdown', () => (w.down ??= performance.now()), { capture: true, once: true });
    addEventListener('pointerup', () => (w.up ??= performance.now()), { capture: true, once: true });
    const tick = (t) => {
      w.frames.push(t);
      if (w.on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await drag();
  return page.evaluate(() => {
    const w = window.__frames;
    w.on = false;
    const gaps = w.frames.slice(1).map((t, i) => t - w.frames[i]).sort((a, b) => a - b);
    // Where each long gap starts, in ms from the press (and from the release), to tell a stall at either from one between.
    const long = w.frames.slice(1).flatMap((t, i) => (t - w.frames[i] > 34 ? [{ gap: Math.round(t - w.frames[i]), afterPress: Math.round(w.frames[i] - (w.down ?? 0)), afterRelease: w.up === null ? null : Math.round(w.frames[i] - w.up) }] : []));
    return { frames: w.frames.length, medianGap: Math.round(gaps[gaps.length >> 1] ?? 0), worstGap: Math.round(gaps.at(-1) ?? 0), over34: gaps.filter((g) => g > 34).length, long };
  });
}

/** A mouse drag from the centre of `selector`, by (dx, dy) out and back in `steps` moves each way. */
async function drag(page, name, selector, dx, dy, steps = 30) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) return results.push({ drag: name, error: `nothing at ${selector}` });
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(box.height / 2, 20);
  const seen = await frames(page, async () => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    const path = [...Array(steps).keys()].map((i) => (i + 1) / steps);
    for (const t of [...path, ...path.reverse()]) {
      await page.mouse.move(x + dx * t, y + dy * t);
      await sleep(16);
    }
    await page.mouse.up();
    await sleep(300);
  });
  results.push({ drag: name, ...seen });
  await sleep(800);
}

async function wheel(page, name, x, y, deltaY, steps = 40) {
  await page.mouse.move(x, y);
  const seen = await frames(page, async () => {
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, deltaY);
      await sleep(16);
    }
  });
  results.push({ drag: name, ...seen });
  await sleep(800);
}

// A laptop.
if (only !== 'phone') {
  const page = await openLongChapter({ width: 1440, height: 900 }, false);
  await wheel(page, 'laptop: book, mouse wheel', 600, 450, 80);
  await openPlace(page, 'Vocabulary');
  await page.getByRole('button', { name: 'Most frequent' }).first().click().catch(() => {});
  await sleep(1000);
  await drag(page, 'laptop: Vocabulary edge', '#vocab-panel .panel-resizer', -300, 0);
  await page.locator('#vocab-panel .vb-row').first().click();
  await sleep(1500);
  await drag(page, 'laptop: Vocabulary edge, word open', '#vocab-panel .panel-resizer', 200, 0);
  await openPlace(page, 'Settings');
  await drag(page, 'laptop: Settings edge', '.frame-column[open] .panel-resizer', -200, 0);
  await page.context().close();
}

// A phone-size page (touch emulated; the drags are done with the mouse, which the app's pointer handlers take alike).
if (only !== 'laptop') {
  const page = await openLongChapter({ width: 393, height: 852 }, true);
  await wheel(page, 'phone: book, scrolled', 200, 500, 60);
  await dismiss(page);
  // A word near the top of the screen: a tap opens its panel.
  const at = await page.evaluate(() => {
    const root = document.querySelector('.book-host')?.shadowRoot ?? document;
    const word = [...root.querySelectorAll('.hl-word')].find((w) => {
      const r = w.getBoundingClientRect();
      return r.top > 150 && r.top < 300 && r.width > 20;
    });
    const r = word?.getBoundingClientRect();
    return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (at) await page.touchscreen.tap(at.x, at.y);
  await page.waitForSelector('.hl-popup-handle', { timeout: 10_000 }).catch(() => {});
  await sleep(1500);
  await drag(page, 'phone: word panel by its handle', '.hl-popup-handle', 0, -240);
  await page.context().close();
}

await browser.close();
console.log(`\n${engine}${slower > 1 ? `, processor ${slower}× slower` : ''}: frame gaps while dragging (a smooth drag: median 17 ms, none over 34 ms)`);
for (const r of results) console.log(JSON.stringify(r));
