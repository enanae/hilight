#!/usr/bin/env node
/**
 * Memory of a long book in WebKit, Safari's engine, while the reader reads on (Ane, 18 Dec 2026: 默读 and her Spanish
 * Harry Potter closed on her iPhone after a few Next words). The reader with 30,000 saved words and a book of about a
 * million characters (e2e/fixtures/long-books.mjs) is restored from its backup at phone size; then the tool steps
 * through words, scrolls and opens Vocabulary, and prints the memory of WebKit's page process after each step.
 *
 *   node tools/webkit-memory.mjs --app http://127.0.0.1:4173/hilight/ --language ko --words 100000 --steps 120 --budget 300
 *
 * --voice reads each word aloud with the Piper voice of the language (Settings > Reading, "Voice for reading aloud"),
 * fetched from the voices' site; --translate presses "Translate the sentence" at the first word, which fetches the
 * translation models, and then every 10 words. Both need --online; with either, reading on is measured from the most
 * WebKit held once the voice or engine was loaded. --backup-budget fails the run when WebKit, while
 * the backup is added, holds more than that many MB above the start page (20 Dec 2026: about 300 MB for 30,000 words
 * in the iPhone simulator).
 * --online lets the page reach Wiktionary, as on a phone; without it, outside requests fail. --budget fails the run
 * (exit 1) when the most WebKit's processes hold while the reader reads on passes the most they held while the book
 * was opened by more than that many MB, or the page crashes. Peak against peak: WebKit collects garbage late, so its
 * memory rises and falls by hundreds of MB while stepping (20 Dec run: 1,480-1,990 MB over 160 words, levelling off
 * below the opening's 2,140), and a low point after opening is no fair start. Either limit is on the most WebKit holds,
 * so the run stops at the step that goes over it (memory-limit.mjs). Linux only (`ps`). Run on every pull request that changes the app by .github/workflows/speed-budget.yml.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader } from '../e2e/fixtures/long-books.mjs';
import { memoryLimit, OverMemoryLimit } from './memory-limit.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
/** The MB given with a limit's option, or null when the run has no such limit. */
const limitMb = (name) => (args.includes(name) ? Number(value(name)) : null);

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
  const voice = args.includes('--voice');
  const translate = args.includes('--translate');
  const { backup } = longBookReader(language, { words: Number(value('--words', '30000')) });
  const path = join(mkdtempSync(join(tmpdir(), 'hilight-long-')), `long-${language}.json`);
  writeFileSync(path, JSON.stringify(backup));

  const browser = await playwright.webkit.launch();
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, deviceScaleFactor: 3 });
  if (!args.includes('--online')) await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  if (translate) {
    // What the translation engine reports of its own memory (bergamot.worker.ts: started, translated, failed).
    await context.addInitScript(() => {
      const engine = [];
      Object.defineProperty(window, '__engine', { value: engine });
      const Base = window.Worker;
      window.Worker = class extends Base {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', ({ data }) => {
            if (data && (typeof data.memoryBytes === 'number' || data.type === 'failed')) engine.push(data.type === 'failed' ? `failed: ${String(data.error).slice(0, 80)}` : `${data.type} ${Math.round(data.memoryBytes / 1048576)} MB`);
          });
        }
      };
    });
  }
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  let crashed = false;
  page.on('crash', () => {
    crashed = true;
    console.log('PAGE CRASHED');
  });
  let most = 0;
  /** Stops the run once WebKit holds too much; there is no limit until the start it is measured from is known. */
  let stopOver = () => {};
  const report = (label) => {
    const now = webkitMb();
    most = Math.max(most, now.all);
    console.log(`MEMORY ${label.padEnd(16)} ${JSON.stringify(now)}`);
    stopOver(now.all, label);
    return now;
  };

  // The choices are there before the app first starts. Set on the open page and read by reloading it, they cost a run
  // now and then: WebKit refuses fewer than 1 reload in 100 while the start page still loads parts of the app ahead
  // ("internal error", 22 Dec 2026; live and dev alike). A reader keeps the page they had, and the next reload works.
  await context.addInitScript(
    ({ code, pack, voice }) => {
      if (pack) localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' }));
      if (voice) {
        localStorage.setItem('hilight-listen-voice', 'hilight');
        localStorage.setItem('hilight-read-aloud', 'on');
      }
    },
    { code: language, pack: language === 'zh' || language === 'ja' || language === 'ko', voice },
  );
  // The page's own markup is enough to go on: the service worker may still be storing the app.
  await page.goto(app, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  // The start page measured once it is drawn and has settled: measured at its first markup, the same peak while the
  // backup was added came out 352, 486 and 548 MB above it on three runs of one build (21 Dec 2026).
  const restore = page.locator('.start-back .backup-open-input');
  await restore.waitFor({ state: 'attached', timeout: 120_000 });
  await sleep(3000);
  const start = report('start page');
  await restore.setInputFiles(path);
  await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((e) => e.click(), null, { timeout: 120_000 });
  // Sampled each second while the backup is added: its most, not only where it ends.
  const stopOverAdding = memoryLimit({ from: start.all, allowed: limitMb('--backup-budget'), above: 'the start page', setting: '--backup-budget' });
  let adding = start.all;
  const added = page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 600_000 });
  for (let done = false; !done; ) {
    done = await Promise.race([added.then(() => true), sleep(1000).then(() => false)]);
    const now = webkitMb().all;
    adding = Math.max(adding, now);
    stopOverAdding(now, 'adding the backup');
  }
  await page.keyboard.press('Escape');
  await sleep(500);
  report('backup added');
  const addGrew = adding - start.all;
  console.log(`WebKit held at most ${adding} MB while the backup was added, ${addGrew} MB above the start page.`);
  await page.getByRole('button', { name: 'Continue reading' }).first().evaluate((e) => e.click(), null, { timeout: 10_000 });
  await page.waitForFunction(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-word'), null, { timeout: 120_000 });
  await page.waitForFunction(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, null, { timeout: 300_000 });
  for (let i = 0; i < 6; i++) {
    await sleep(5000);
    report(`opened +${(i + 1) * 5} s`);
  }
  let opening = most;
  most = 0;
  /** From here on WebKit may hold only so much more than while the book was opened. */
  const limitReadingOn = () => {
    stopOver = memoryLimit({ from: opening, allowed: limitMb('--budget'), above: 'the most held while the book was opened', setting: '--budget' });
  };
  if (!voice && !translate) limitReadingOn();

  const centre = (b) => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
  const word = await page.evaluate(() => {
    const spans = [...document.querySelector('.epub-scroller > div').shadowRoot.querySelectorAll('.hl-word:not([data-cont])')];
    const b = spans.map((s) => s.getBoundingClientRect()).find((b) => b.top > 160 && b.top < 500);
    return { left: b.left, top: b.top, width: b.width, height: b.height };
  });
  await page.touchscreen.tap(centre(word).x, centre(word).y);
  await page.waitForFunction(() => document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word'), null, { timeout: 60_000 });
  report('word tapped');
  const pressTranslate = async () => {
    const pressed = await page.evaluate(() => {
      const button = document.querySelector('.hl-popup button[aria-label="Translate the sentence"]');
      button?.click();
      return button !== null;
    });
    if (!pressed) return false;
    for (let i = 0; i < 600; i++) {
      await sleep(500);
      // Where the download is asked about first, its Download button is pressed.
      const state = await page.evaluate(() => {
        const popup = document.querySelector('.hl-popup');
        const download = [...(popup?.querySelectorAll('button') ?? [])].find((b) => /^Download/u.test(b.textContent?.trim() ?? ''));
        download?.click();
        return download ? 'asked' : /Translating|Downloading|%/u.test(popup?.innerText ?? '') ? 'working' : 'done';
      });
      if (state === 'done') return true;
    }
    return false;
  };
  if (voice) {
    // A reader who chose the Piper voice is offered its download at the first word read aloud: Download, then wait
    // until the first word has been said.
    const offered = await page.waitForFunction(() => [...document.querySelectorAll('button')].find((b) => /^Download/u.test(b.textContent?.trim() ?? '') && b.getBoundingClientRect().width > 0) ?? null, null, { timeout: 30_000 }).catch(() => null);
    if (offered) await offered.asElement().evaluate((b) => b.click());
    await page.waitForFunction(() => document.querySelector('.word-panel-low-listen[aria-busy="true"]') === null, null, { timeout: 600_000, polling: 1000 }).catch(() => null);
    console.log(`voice: ${offered ? 'downloaded' : 'no download offered'}`);
    report('voice ready');
  }
  if (translate) {
    console.log(`translation at the first word: ${(await pressTranslate()) ? 'done' : 'not offered or not done in 5 min'}`);
    report('translated');
  }
  for (let i = 1; i <= steps; i++) {
    const next = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.hl-popup button')].find((b) => /Next word/.test(b.textContent) && b.getBoundingClientRect().width > 0);
      const r = b.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    await page.touchscreen.tap(centre(next).x, centre(next).y);
    await sleep(voice ? 2000 : 800);
    if (translate && i % 10 === 0) await pressTranslate();
    report(`Next word ${i}`);
    // The voice or translation engine is loaded at the first word, and works out its first answer at the next one, as
    // when the book was opened: reading on is measured from the most WebKit held until then. Taken at "voice ready",
    // the start left out the voice's first speech, and one run of the same code read 253 MB where others read 163-205
    // (dev to main, 21 Dec 2026; flat from the fifth word on).
    if ((voice || translate) && i === 1) {
      opening = Math.max(opening, most);
      most = 0;
      limitReadingOn();
    }
    if (translate) console.log(`  engine: ${(await page.evaluate(() => window.__engine.splice(0))).join(', ') || 'nothing'}`);
  }
  if (voice) {
    // The voice marks its steps (hilight-voice-…): proof that the Piper voice was loaded and spoke, not the device's.
    const marks = await page.evaluate(() => performance.getEntriesByType('mark').map((m) => m.name).filter((name) => name.startsWith('hilight-voice')));
    console.log(`voice steps marked: ${marks.length > 0 ? [...new Set(marks)].join(', ') : 'none'}`);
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
  if (crashed) {
    console.log('The page crashed.');
    process.exitCode = 1;
  }
}

main().catch((error) => {
  // Exit at once: an open browser would keep Node, and the CI job, waiting until its timeout.
  console.error(error instanceof OverMemoryLimit ? `${error.message} See e2e/long-book-memory.e2e.mjs for the same steps in Chrome.` : error);
  process.exit(1);
});
