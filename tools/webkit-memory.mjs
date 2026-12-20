#!/usr/bin/env node
/**
 * Memory of a long book in WebKit, Safari's engine, while the reader reads on (Ane, 18 Dec 2026: 默读 and her Spanish
 * Harry Potter closed on her iPhone after a few Next words). The reader with 30,000 saved words and a book of about a
 * million characters (e2e/fixtures/long-books.mjs) is restored from its backup at phone size; then the tool steps
 * through words, scrolls and opens Vocabulary, and prints the memory of WebKit's page process after each step.
 *
 *   node tools/webkit-memory.mjs --app http://127.0.0.1:4173/hilight/ --language ko --words 100000 --steps 120 --budget 300
 * --online lets the page reach Wiktionary, as on a phone; without it, outside requests fail. --budget fails the run
 * (exit 1) when the most WebKit's processes hold while the reader reads on passes the most they held while the book
 * was opened by more than that many MB, or the page crashes. Peak against peak: WebKit collects garbage late, so its
 * memory rises and falls by hundreds of MB while stepping (20 Dec run: 1,480-1,990 MB over 160 words, levelling off
 * below the opening's 2,140), and a low point after opening is no fair start. Linux only (`ps`). Run on every pull request that changes the app by .github/workflows/speed-budget.yml.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader } from '../e2e/fixtures/long-books.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

/** The memory of WebKit's largest page process and of all its processes, in MB. */
function webkitMb() {
  const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n').filter((line) => /WebKit|webkit/.test(line));
  const mb = (line) => Number(line.trim().split(/\s+/)[0]) / 1024;
  const pages = lines.filter((line) => /WebProcess/.test(line)).map(mb);
  return { page: Math.round(Math.max(0, ...pages)), all: Math.round(lines.reduce((sum, line) => sum + mb(line), 0)) };
}

async function main() {
  const require = createRequire(import.meta.url);
  const playwright = require('playwright');
  const app = value('--app', 'http://127.0.0.1:4173/hilight/');
  const language = value('--language', 'es');
  const steps = Number(value('--steps', '40'));
  const budget = value('--budget', null);
  const { backup } = longBookReader(language, { words: Number(value('--words', '30000')) });
  const path = join(mkdtempSync(join(tmpdir(), 'hilight-long-')), `long-${language}.json`);
  writeFileSync(path, JSON.stringify(backup));

  const browser = await playwright.webkit.launch();
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, deviceScaleFactor: 3 });
  if (!args.includes('--online')) await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  let crashed = false;
  page.on('crash', () => {
    crashed = true;
    console.log('PAGE CRASHED');
  });
  let most = 0;
  const report = (label) => {
    const now = webkitMb();
    most = Math.max(most, now.all);
    console.log(`MEMORY ${label.padEnd(16)} ${JSON.stringify(now)}`);
    return now;
  };

  await page.goto(app);
  if (language === 'zh' || language === 'ja' || language === 'ko') {
    await page.evaluate((code) => localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' })), language);
    await page.reload();
  }
  report('start page');
  await page.locator('.start-back .backup-open-input').setInputFiles(path);
  await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((e) => e.click(), null, { timeout: 120_000 });
  await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 600_000 });
  await page.keyboard.press('Escape');
  await sleep(500);
  report('backup added');
  await page.getByRole('button', { name: 'Continue reading' }).first().evaluate((e) => e.click(), null, { timeout: 10_000 });
  await page.waitForFunction(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-word'), null, { timeout: 120_000 });
  await page.waitForFunction(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, null, { timeout: 300_000 });
  for (let i = 0; i < 6; i++) {
    await sleep(5000);
    report(`opened +${(i + 1) * 5} s`);
  }
  const opening = most;
  most = 0;

  const centre = (b) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
  const word = await page.evaluate(() => {
    const spans = [...document.querySelector('.epub-scroller > div').shadowRoot.querySelectorAll('.hl-word:not([data-cont])')];
    const b = spans.map((s) => s.getBoundingClientRect()).find((b) => b.top > 160 && b.top < 500);
    return { left: b.left, top: b.top, width: b.width, height: b.height };
  });
  await page.touchscreen.tap(centre(word).x, centre(word).y);
  await page.waitForFunction(() => document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word'), null, { timeout: 60_000 });
  report('word tapped');
  for (let i = 1; i <= steps; i++) {
    const next = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.hl-popup button')].find((b) => /Next word/.test(b.textContent) && b.getBoundingClientRect().width > 0);
      const r = b.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    await page.touchscreen.tap(centre(next).x, centre(next).y);
    await sleep(800);
    report(`Next word ${i}`);
  }
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await page.mouse.move(196, 560);
  for (let i = 1; i <= 10; i++) {
    for (let j = 0; j < 10; j++) {
      await page.mouse.wheel(0, 80);
      await sleep(16);
    }
    await sleep(800);
    report(`scrolled ${i}`);
  }
  await sleep(10_000);
  report('at rest');
  await browser.close();
  const grew = most - opening;
  console.log(`WebKit held at most ${most} MB while reading on and at most ${opening} MB while opening the book (${grew > 0 ? `${grew} MB more` : 'no more'}).`);
  if (crashed || (budget !== null && grew > Number(budget))) {
    console.log(crashed ? 'The page crashed.' : `Over the budget of ${budget} MB. See e2e/long-book-memory.e2e.mjs for the same steps in Chrome.`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  // Exit at once: an open browser would keep Node, and the CI job, waiting until its timeout.
  console.error(error);
  process.exit(1);
});
