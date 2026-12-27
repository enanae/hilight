#!/usr/bin/env node
/**
 * Reading through an update (13 Dec 2026, Ane: lag came back right after the evening's updates; 12 Dec: work an update
 * can't avoid must stay out of the way of reading, or say clearly that the app is getting ready). The full-size book and
 * the well-used reader, at phone size, through the life of an update:
 *
 *   1. the OLD build opens the reader's words and book, and its service worker keeps the app's files;
 *   2. the site now serves the NEW build: the reader reads on in the old version while the new one downloads in the
 *      background ("while the update downloads");
 *   3. the app is closed and opened again, so the new version starts, with its one-time work on the old version's data
 *      ("first open after the update"), and the reader taps a word, presses Next word and scrolls.
 * The saved words, phrases, notes, books and places are counted before and after: any count that drops fails the
 * probe (exit code 1), whatever its speed.
 * The old data holds names that an earlier version glued onto an ordinary word ("Zorblat Ahora"), as Ane's did, so
 * the new version's one-time fixes have work to do.
 *
 * In Chrome (--engine chromium, the default) the processor is slowed 4x and long frames come from Long Animation
 * Frames, with their scripts; in WebKit, from the gaps between frames.
 *
 *   node tools/update-probe.mjs --old /tmp/dist-old --new /tmp/dist-new [--engine webkit] [--out result.json]
 *   [--budget] fails (exit code 1) over UPDATE_BUDGET below (Chrome only).
 *   node tools/update-probe.mjs --judge run1.json run2.json run3.json [--against same1.json same2.json same3.json] [--each]: the
 *   median of runs against UPDATE_BUDGET, beside an update that changes no code, as the speed-budget workflow judges.
 *   [--detail] prints the scripts of each long frame; [--profile file.cpuprofile] records the first open (Chrome).
 *   [--no-names] leaves out the names to give back.
 * The two folders are vite builds (`npx vite build --outDir …`); this script serves them itself, one at a time, on the
 * same address, as the real site does across an update.
 */
import { createReadStream, existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { writeFullBook } from '../e2e/fixtures/full-book.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const oldDir = value('--old', null);
const newDir = value('--new', null);
const engine = value('--engine', 'chromium');
const out = value('--out', null);
const SLOWER = 4;

/**
 * Longest frame and time blocked in all (each long frame's time past 50 ms) on the first open after the update, in ms,
 * in Chrome at 4x slower: what --budget holds the new version to. Before the fix of 13 Dec (the name fix splitting the
 * whole chapter again in one go) that open measured 2,300-2,650 ms / 4,250-4,500 ms; after it, about 550 / 2,900.
 * The phase while the update downloads runs the OLD version's code, so it is reported, not judged.
 */
export const UPDATE_BUDGET = { frame: 800, blocked: 4000 };

/** The middle value: of three runs, the one a single slow moment of a shared machine cannot move. */
export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** How much more time blocked the change's first open may take than an update that changes no code, on the same machine. */
export const UPDATE_OVER_SAME = 1000;

/**
 * --judge a.json b.json c.json [--against x.json y.json z.json]: the median of several runs' first open (each from
 * --out) against UPDATE_BUDGET. One run on a shared CI machine swung from 2.1 to 4.3 s blocked for the same builds, and
 * a whole job on a slower machine measured 4.8-5.1 s with no change to the app at all (14 Dec 2026). So --against gives
 * runs of an update that changes no code (the base build again, under a new service worker) on the same machine: the
 * time blocked passes when within UPDATE_BUDGET, or when no more than UPDATE_OVER_SAME above that. The fix of 13 Dec
 * took about 1,500 ms off it, so a slowdown that size still fails. The longest frame is always held to the budget.
 * --each passes only when every run is within the budget: two such runs settle the median of three.
 */
const runsOf = (files) => files.map((file) => JSON.parse(readFileSync(file, 'utf8')).results['first open after the update']);
const filesAfter = (flag) => {
  if (!args.includes(flag)) return [];
  const rest = args.slice(args.indexOf(flag) + 1);
  const end = rest.findIndex((a) => a.startsWith('--'));
  return end === -1 ? rest : rest.slice(0, end);
};
if (args.includes('--judge')) {
  const runs = runsOf(filesAfter('--judge'));
  const same = runsOf(filesAfter('--against'));
  if (runs.length === 0) throw new Error('Give --judge the result files of the runs (--out).');
  const show = (label, list) => list.forEach((r, i) => console.log(`  ${label} ${i + 1}: longest frame ${String(r.frame).padStart(5)} ms, blocked ${String(r.blocked).padStart(5)} ms`));
  show('no code changed, run', same);
  show('this change, run', runs);
  const frame = median(runs.map((r) => r.frame));
  const blocked = median(runs.map((r) => r.blocked));
  const sameBlocked = same.length > 0 ? median(same.map((r) => r.blocked)) : null;
  const allowed = sameBlocked === null ? UPDATE_BUDGET.blocked : Math.max(UPDATE_BUDGET.blocked, sameBlocked + UPDATE_OVER_SAME);
  if (args.includes('--each')) {
    const within = runs.every((r) => r.frame <= UPDATE_BUDGET.frame && r.blocked <= UPDATE_BUDGET.blocked);
    console.log(within ? `  ok   each of ${runs.length} runs is within the budget (${UPDATE_BUDGET.frame} / ${UPDATE_BUDGET.blocked})` : '  not every run is within the budget');
    process.exit(within ? 0 : 1);
  }
  const bad = frame > UPDATE_BUDGET.frame || blocked > allowed;
  const against = sameBlocked === null ? '' : `; with no code changed ${sameBlocked} ms, so up to ${allowed} ms here`;
  console.log(`  ${bad ? 'OVER' : 'ok  '} first open after the update, median of ${runs.length}: longest frame ${frame} ms (budget ${UPDATE_BUDGET.frame}), blocked ${blocked} ms (budget ${UPDATE_BUDGET.blocked}${against})`);
  process.exit(bad ? 1 : 0);
}
if (!oldDir || !newDir) throw new Error('Give --old and --new: two vite build folders.');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain' };

/** The site: /hilight/… from `root.dir`, which the update changes. */
const root = { dir: oldDir };
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
  if (!path.startsWith('/hilight/')) return void response.writeHead(404).end();
  let file = normalize(join(root.dir, path.slice('/hilight/'.length)));
  if (!file.startsWith(normalize(root.dir))) return void response.writeHead(403).end();
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root.dir, 'index.html');
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const app = `http://127.0.0.1:${server.address().port}/hilight/`;

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const files = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));
const browser = await playwright[engine].launch();
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: engine === 'chromium', deviceScaleFactor: 3 });
await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
await context.addInitScript(() => {
  const w = { phase: 'opening', frames: [], last: 0 };
  window.__update = w;
  if (PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
    w.loaf = true;
    new PerformanceObserver((list) => {
      for (const f of list.getEntries()) {
        const top = [...(f.scripts ?? [])].sort((a, b) => b.duration - a.duration)[0];
        w.frames.push({ phase: w.phase, ms: Math.round(f.duration), blocked: Math.round(f.blockingDuration ?? Math.max(0, f.duration - 50)), what: top ? `${top.invoker} ${top.sourceFunctionName || ''} ${(top.sourceURL || '').split('/').pop()}:${top.sourceCharPosition}` : '',
          scripts: (f.scripts ?? []).map((s) => `${Math.round(s.duration)}ms(layout ${Math.round(s.forcedStyleAndLayoutDuration)}) ${s.invoker} ${(s.sourceURL || '').split('/').pop()}:${s.sourceCharPosition}`).join(' | '),
          render: Math.round(f.startTime + f.duration - (f.renderStart || f.startTime + f.duration)), style: Math.round(f.styleAndLayoutStart ? f.startTime + f.duration - f.styleAndLayoutStart : 0) });
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
  } else {
    const tick = (t) => {
      if (w.last && t - w.last > 50) w.frames.push({ phase: w.phase, ms: Math.round(t - w.last), blocked: Math.round(t - w.last - 50), what: '' });
      w.last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
});

const bookRoot = () => document.querySelector('.epub-scroller > div')?.shadowRoot;
/**
 * Words on screen that a tap reaches. Since the loading page (PR 1104) the text is laid out under it before it lifts,
 * and it takes taps until it does: a tap on a word seen under it opened nothing, and read() waited a minute for a panel
 * (WebKit, 17 Dec, where the lift comes later). So the loading page must be gone, or fading out (it then takes no taps).
 */
const wordsShown = (page) =>
  page.waitForFunction(() => {
    if (document.querySelector('.hl-loading-overlay.first:not(.lifting)')) return false;
    const r = document.querySelector('.epub-scroller > div')?.shadowRoot;
    return [...(r?.querySelectorAll('.hl-word') ?? [])].some((s) => { const b = s.getBoundingClientRect(); return b.top > 0 && b.top < innerHeight; });
  }, null, { timeout: 120_000, polling: 'raf' });
const phase = (page, name) => page.evaluate((name) => (window.__update.phase = name), name);
async function slowed(page, on) {
  if (engine !== 'chromium') return;
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: on ? SLOWER : 1 });
}

/** A minute of reading: tap a word, Next word a few times, close, scroll. */
async function read(page) {
  const word = await page.evaluate(() => {
    const r = document.querySelector('.epub-scroller > div').shadowRoot;
    const span = [...r.querySelectorAll('.hl-word:not([data-cont])')].find((s) => { const b = s.getBoundingClientRect(); return b.top > 150 && b.top < 320 && (s.dataset.word ?? '').length > 3; });
    const b = span.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  // Nothing lies over the word where the tap lands (the text is in the book's shadow root, so its host answers).
  await page.waitForFunction(({ x, y }) => document.elementFromPoint(x, y) === document.querySelector('.epub-scroller > div'), word, { timeout: 60_000 });
  await page.touchscreen.tap(word.x, word.y);
  await page.waitForFunction(() => document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word'), null, { timeout: 60_000 });
  for (let i = 0; i < 4; i++) {
    await sleep(800);
    const next = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.hl-popup button')].find((b) => /Next word/.test(b.textContent) && b.getBoundingClientRect().width > 0);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (next) await page.touchscreen.tap(next.x, next.y);
  }
  await sleep(800);
  await page.keyboard.press('Escape');
  await sleep(800);
  await page.mouse.move(187, 560);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 10; j++) {
      await page.mouse.wheel(0, 40);
      await sleep(16);
    }
    await sleep(900);
  }
}

/**
 * What the reader has kept, counted from the stored data itself: saved words, phrases, notes, books on the shelf and
 * places in books. An update must keep every one (docs/keeping-words-safe.md): the probe fails if any count drops.
 */
async function keptData(page) {
  return page.evaluate(async () => {
    const count = (name, store) =>
      new Promise((resolve) => {
        const request = indexedDB.open(name);
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => resolve(0);
        request.onsuccess = () => {
          const db = request.result;
          const done = (n) => {
            db.close();
            resolve(n);
          };
          if (!db.objectStoreNames.contains(store)) return done(0);
          const c = db.transaction(store).objectStore(store).count();
          c.onsuccess = () => done(c.result);
          c.onerror = () => done(0);
        };
      });
    const places = JSON.parse(localStorage.getItem('hilight-book-positions') ?? '[]').length;
    return {
      words: await count('hilight-vocab', 'words'),
      phrases: await count('hilight-phrases', 'phrases'),
      notes: await count('hilight-notes', 'notes'),
      books: await count('hilight-library', 'books'),
      places,
    };
  });
}

// 1. The old version, with the reader's words and book, its files kept by its service worker.
let page = await context.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(app);
await page.locator('.start-back .backup-open-input').setInputFiles(files.fullProfile);
await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((e) => e.click(), null, { timeout: 15_000 });
await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 30_000 });
// Names an earlier version made of a name and an ordinary word, as in Ane's Spanish Harry Potter.
if (!args.includes('--no-names')) await page.evaluate(() => {
  const all = JSON.parse(localStorage.getItem('hilight-corrections') ?? '{}');
  const es = all.es ?? { joins: [], splits: [], forms: [], names: [] };
  es.names = [...(es.names ?? []), 'Zorblat Ahora', 'Quenvik Entonces', 'Mirdel Pero'];
  all.es = es;
  localStorage.setItem('hilight-corrections', JSON.stringify(all));
});
await page.keyboard.press('Escape');
await sleep(500);
await page.getByRole('button', { name: 'Continue reading' }).first().evaluate((e) => e.click(), null, { timeout: 10_000 });
await wordsShown(page);
await sleep(12_000);
await page.reload();
await wordsShown(page);
await page.waitForFunction(() => navigator.serviceWorker?.controller ?? !('serviceWorker' in navigator), null, { timeout: 60_000 });
await sleep(8000);
const keptBefore = await keptData(page);
console.log(`old version: book open, files kept; ${JSON.stringify(keptBefore)}`);

// 2. The site serves the new version; the reader reads on in the old one while it downloads.
root.dir = newDir;
await page.reload();
await wordsShown(page);
await phase(page, 'while the update downloads');
await slowed(page, true);
await read(page);
await sleep(4000);
await slowed(page, false);
await page.waitForFunction(() => navigator.serviceWorker?.getRegistration().then((r) => !!r?.waiting), null, { timeout: 120_000, polling: 1000 }).catch(() => console.log('(no new version waiting after 2 minutes)'));
const during = await page.evaluate(() => window.__update.frames.filter((f) => f.phase === 'while the update downloads'));
await page.close();
console.log('new version downloaded; app closed');

// 3. The app opened again: the new version starts on the old version's data. The waiting worker takes over once no
// page uses the old one; a moment after the close it has.
/** A version as its page names it (build-name-plugin.ts); one from before 23 Dec 2026 names only its main script. */
const versionOf = (html) => (html.match(/<meta name="build" content="(\w+)"/) ?? html.match(/<script type="module"[^>]*\/(index-[\w-]+\.js)"/))?.[1];
const wanted = versionOf(readFileSync(join(newDir, 'index.html'), 'utf8'));
let opened = 0;
for (let tries = 0; ; tries++) {
  await sleep(3000);
  page = await context.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await slowed(page, true);
  opened = Date.now();
  await page.goto(app);
  const running = versionOf(await page.evaluate(() => document.documentElement.outerHTML));
  if (running === wanted) break;
  if (tries === 4) throw new Error(`the new version did not start (${running}, wanted ${wanted})`);
  await page.close();
}
const profiling = value('--profile', null);
let profiler = null;
if (profiling && engine === 'chromium') {
  profiler = await context.newCDPSession(page);
  await profiler.send('Profiler.enable');
  await profiler.send('Profiler.setSamplingInterval', { interval: 500 });
  await profiler.send('Profiler.start');
}
await wordsShown(page);
const wordsAfter = Date.now() - opened;
const keptAfter = await keptData(page);
const lost = Object.keys(keptBefore).filter((kind) => keptAfter[kind] < keptBefore[kind]);
console.log(`new version: ${JSON.stringify(keptAfter)}`);
if (lost.length) {
  console.log(`  DATA LOST in the update: ${lost.map((kind) => `${kind} ${keptBefore[kind]} -> ${keptAfter[kind]}`).join(', ')}`);
  process.exitCode = 1;
}
await phase(page, 'first open after the update');
await sleep(3000);
await read(page);
await sleep(8000);
if (profiler) writeFileSync(profiling, JSON.stringify((await profiler.send('Profiler.stop')).profile));
await slowed(page, false);
const first = await page.evaluate(() => window.__update.frames.filter((f) => f.phase === 'first open after the update'));
await browser.close();
server.close();

const results = {};
for (const [name, frames] of [['while the update downloads', during], ['first open after the update', first]]) {
  const worst = [...frames].sort((a, b) => b.ms - a.ms);
  results[name] = { frame: worst[0]?.ms ?? 0, blocked: frames.reduce((sum, f) => sum + f.blocked, 0), longest: worst.slice(0, 5) };
}
console.log(`\n${engine}${engine === 'chromium' ? `, ${SLOWER}x slower` : ''}: words on screen ${wordsAfter} ms after the first open on the new version`);
let over = false;
for (const [name, r] of Object.entries(results)) {
  const judged = name === 'first open after the update' && engine === 'chromium';
  const bad = judged && (r.frame > UPDATE_BUDGET.frame || r.blocked > UPDATE_BUDGET.blocked);
  over ||= bad;
  console.log(`  ${bad ? 'OVER' : 'ok  '} ${name.padEnd(28)} longest frame ${String(r.frame).padStart(5)} ms, blocked ${String(r.blocked).padStart(5)} ms${judged ? `   (budget ${UPDATE_BUDGET.frame} / ${UPDATE_BUDGET.blocked})` : ''}`);
  for (const f of r.longest) console.log(`         ${f.ms} ms  ${f.what}${args.includes('--detail') ? `\n            render ${f.render} ms, style+layout ${f.style} ms; ${f.scripts}` : ''}`);
}
if (out) writeFileSync(out, JSON.stringify({ engine, wordsAfter, results }, null, 2));
if (args.includes('--budget') && over) process.exitCode = 1;
