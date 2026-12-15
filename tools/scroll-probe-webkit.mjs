#!/usr/bin/env node
/**
 * Wheel scrolling measured with real painting (thread "Make browser scrolling always smooth", 14 Dec 2026). The cloud's
 * headless Chrome paints in software, so run this on a Mac. It opens the full-size book with the well-used reader
 * (4,000 saved words, so the page is full of highlights) at laptop size in WebKit (Safari's engine) or Chrome, scrolls
 * with the mouse wheel and as a trackpad does, and prints the gaps between the frames drawn meanwhile: smooth is a
 * frame every 16.7 ms.
 *
 *   npm install --no-save playwright && npx playwright install webkit chromium
 *   npx vite build && npx vite preview --port 4173 &
 *   node tools/scroll-probe-webkit.mjs --app http://127.0.0.1:4173/hilight/ [--engine webkit|chromium] [--css "<rules>"]
 *
 * --css puts extra style rules into the page and into the book (its shadow root), to see what a part costs, e.g.
 * --css ".top-strip{display:none}".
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
const css = value('--css', '');
const rounds = Number(value('--rounds', '3'));
const { fullProfile } = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));

// Chromium's full build paints on the graphics chip; the default headless shell paints in software.
const browser = await playwright[engine].launch(engine === 'chromium' ? { channel: 'chromium' } : {});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();

await page.goto(app);
await page.setInputFiles('.start-back .backup-open-input', fullProfile);
await page.getByRole('button', { name: 'Add from this backup' }).first().click({ timeout: 15_000 });
await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 30_000 });
await page.keyboard.press('Escape');
await sleep(800);
await page.getByRole('button', { name: 'Continue reading' }).first().click({ timeout: 10_000 });
await page.waitForSelector('#footline', { timeout: 30_000 });
// Let the opening's background work end, as for a reader who has been reading a while.
await sleep(12_000);
if (css) {
  await page.evaluate((rules) => {
    const add = (root) => {
      const style = document.createElement('style');
      style.textContent = rules;
      (root.head ?? root).appendChild(style);
    };
    add(document);
    for (const host of document.querySelectorAll('*')) if (host.shadowRoot) add(host.shadowRoot);
  }, css);
  await sleep(1000);
}

/** Frame gaps while `scroll` runs. */
async function frames(scroll) {
  await page.evaluate(() => {
    const w = { gaps: [], on: true };
    window.__probe = w;
    let last = 0;
    const tick = (t) => {
      if (!w.on) return;
      if (last) w.gaps.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await scroll();
  return page.evaluate(() => {
    window.__probe.on = false;
    return window.__probe.gaps;
  });
}

const at = { x: 720, y: 450 };
await page.mouse.move(at.x, at.y);
const kinds = {
  // A mouse wheel: steps of 100 px, a frame apart.
  wheel: async () => {
    for (const sign of [1, -1]) {
      for (let i = 0; i < 40; i++) {
        await page.mouse.wheel(0, sign * 100);
        await sleep(16);
      }
      await sleep(600);
    }
  },
  // A trackpad: many small steps.
  trackpad: async () => {
    for (const sign of [1, -1]) {
      for (let i = 0; i < 120; i++) {
        await page.mouse.wheel(0, sign * 18);
        await sleep(8);
      }
      await sleep(600);
    }
  },
};

const summary = (gaps) => {
  const sorted = [...gaps].sort((a, b) => a - b);
  const pick = (q) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0);
  return { frames: gaps.length, median: pick(0.5), p95: pick(0.95), longest: Math.round(sorted.at(-1) ?? 0), over20: gaps.filter((g) => g > 20).length, over34: gaps.filter((g) => g > 34).length };
};

console.log(`\n${engine}, 1440 × 900, full-size book${css ? `, with ${css}` : ''}`);
for (const [name, scroll] of Object.entries(kinds)) {
  for (let r = 0; r < rounds; r++) {
    const s = summary(await frames(scroll));
    console.log(`  ${name.padEnd(9)} frames ${s.frames}, median ${s.median} ms, 95% under ${s.p95} ms, longest ${s.longest} ms, over 20 ms: ${s.over20}, over 34 ms: ${s.over34}`);
  }
}
await browser.close();
