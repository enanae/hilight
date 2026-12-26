/**
 * How long a reader waits to start reading on a phone (felt speed, 9 Dec): the built app served gzipped at /hilight/,
 * Chrome at phone size with the processor slowed 4 times and a slow 4G network (150 ms round trip, 1.6 Mbit/s down;
 * Lighthouse's phone). The network is slowed here in the server, shared by every request, so the service worker's
 * own downloads take their part of it as on a real phone (Chrome's own throttling leaves the worker out). Four moments, each from the reader's action to what they see:
 *
 *   1. first visit: the address typed, to the start page shown (and the bytes it took)
 *   2. first visit: Start with a free book, to the book's first words
 *   3. next visit: the address again (the service worker now keeps the app), to the start page
 *   4. next visit: Continue reading, to the book's first words
 *
 * Run `npx vite build` first. `node tools/load-probe.mjs [--runs 3] [--fast]` (--fast: no throttling).
 *
 * 9 Dec, main before PR (3 runs, medians): first visit start page 2.47 s (458 kB), the free book 0.85 s; next visit
 * start page 0.17 s, Continue reading 0.48 s. The first visit is almost all download: 1.6 Mbit/s is 200 kB a second.
 *
 * 14 Dec: first visit start page 2.14 s (412 kB) because tips.ts imported actions.ts and so the whole reader; after the
 * fix 1.38 s (269 kB), free book 1.47 s, next visit start page 0.51 s. tests/start-page-imports.test.ts keeps it out.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

// Playwright as installed beside this repository, or the machine's own (not a dependency of the app).
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const RUNS = Number(args[args.indexOf('--runs') + 1]) || 3;
const FAST = args.includes('--fast');
// --log: each request as it ends, with its time since the probe's clock was last reset and its bytes on the wire.
const LOG = args.includes('--log');
let clock = performance.now();
const DIST = resolve('dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.wasm': 'application/wasm', '.epub': 'application/epub+zip' };
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);

let sent = 0;
/** The slow network, shared: each response waits its turn for the line, after a round trip. */
const RTT_MS = FAST ? 0 : 150;
const BYTES_PER_MS = FAST ? Infinity : (1.6 * 1024 * 1024) / 8 / 1000;
let lineFreeAt = 0;
const CHUNK = 16 * 1024;
async function sendSlowly(res, body) {
  await new Promise((ok) => setTimeout(ok, RTT_MS));
  for (let at = 0; at < body.length; at += CHUNK) {
    const piece = body.subarray(at, at + CHUNK);
    const now = Date.now();
    lineFreeAt = Math.max(lineFreeAt, now) + piece.length / BYTES_PER_MS;
    const wait = lineFreeAt - now;
    if (wait > 1) await new Promise((ok) => setTimeout(ok, wait));
    res.write(piece);
  }
  res.end();
}
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith('/hilight/')) return void res.writeHead(404).end();
  let file = join(DIST, path.slice('/hilight/'.length) || 'index.html');
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    let body = await readFile(file);
    const ext = extname(file);
    const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': ext === '.html' || file.endsWith('sw.js') ? 'no-cache' : 'max-age=600' };
    if (COMPRESS.has(ext) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
      body = gzipSync(body);
      headers['content-encoding'] = 'gzip';
    }
    sent += body.length;
    headers['content-length'] = body.length;
    res.writeHead(200, headers);
    await sendSlowly(res, body);
    if (LOG) console.log(`  ${String(Math.round(performance.now() - clock)).padStart(6)} ms  ${String(Math.round(body.length / 1000)).padStart(5)} kB  ${path}`);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, ok));
const URL_ = `http://127.0.0.1:${server.address().port}/hilight/`;

/** Whether any element matching `sel` is drawn on screen. */
const visible = (sel) =>
  [...document.querySelectorAll(sel)].some((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top < innerHeight && getComputedStyle(el).visibility !== 'hidden';
  });
/** The book's first words: a word of the book drawn on screen. */
const bookWords = () => {
  // The book's text is drawn in the shadow root of the scroller's child (e2e/lib/page.mjs).
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  if (!root) return false;
  for (const p of root.querySelectorAll('p')) {
    const r = p.getBoundingClientRect();
    if (r.height > 0 && r.top >= 0 && r.top < innerHeight && p.textContent.trim().length > 20) return getComputedStyle(p).opacity !== '0';
  }
  return false;
};

/** 'book' once the book's words show, 'button' once Continue reading does (self-contained: it runs in the page). */
const bookOrButton = () => {
  const root = document.querySelector('.epub-scroller > div')?.shadowRoot;
  for (const p of root?.querySelectorAll('p') ?? []) {
    const r = p.getBoundingClientRect();
    if (r.height > 0 && r.top >= 0 && r.top < innerHeight && p.textContent.trim().length > 20 && getComputedStyle(p).opacity !== '0') return 'book';
  }
  return [...document.querySelectorAll('button')].some((b) => /Continue reading/.test(b.textContent) && b.getBoundingClientRect().height > 0) ? 'button' : null;
};

async function waitTill(page, fn, arg, from) {
  await page.waitForFunction(fn, arg, { polling: 'raf', timeout: 120_000 }).catch(async (error) => {
    await page.screenshot({ path: '/tmp/load-probe-failed.png' });
    throw error;
  });
  return Math.round(performance.now() - from);
}

async function one() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await context.addInitScript(() => {
    if (!localStorage.getItem('hilight-learning')) {
      localStorage.setItem('hilight-learning', 'es');
      localStorage.setItem('hilight-learning-asked', '1');
    }
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (!FAST) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const out = {};
  sent = 0;
  let t = performance.now();
  clock = t;
  await page.goto(URL_, { waitUntil: 'commit' });
  out.firstStart = await waitTill(page, visible, '.start-wide, .start-first', t);
  out.firstStartBytes = sent;
  await page.waitForLoadState('load');
  out.firstLoadEvent = Math.round(performance.now() - t);
  sent = 0;
  t = performance.now();
  if (LOG) console.log(`  ${Math.round(t - clock)} ms: tap on the free book`);
  await page.locator('.start-wide').first().click();
  out.firstBook = await waitTill(page, bookWords, null, t);
  out.firstBookBytes = sent;
  // Let the service worker store the app before the next visit.
  await page.evaluate(() => navigator.serviceWorker?.ready.then(() => new Promise((ok) => setTimeout(ok, 500))));
  await page.waitForTimeout(3000);
  out.swBytes = sent - out.firstBookBytes;
  await page.goto('about:blank');
  sent = 0;
  t = performance.now();
  await page.goto(URL_, { waitUntil: 'commit' });
  out.nextStart = await waitTill(page, visible, '.start-wide, .start-continue, .shelf-book, #shelf, .epub-scroller', t);
  out.nextStartBytes = sent;
  // The book again: where the app opens it by itself, its words; else Continue reading, then its words.
  const next = await page.waitForFunction(bookOrButton, null, { polling: 'raf', timeout: 120_000 });
  if ((await next.jsonValue()) === 'button') {
    out.nextShelf = Math.round(performance.now() - t);
    t = performance.now();
    await page.getByRole('button', { name: /Continue reading/ }).first().click();
    out.nextBook = await waitTill(page, bookWords, null, t);
  } else out.nextBook = Math.round(performance.now() - t);
  await browser.close();
  return out;
}

const results = [];
for (let i = 0; i < RUNS; i++) results.push(await one());
server.close();
const keys = Object.keys(results[0]);
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (const k of keys) {
  const xs = results.map((r) => r[k]);
  const unit = k.endsWith('Bytes') ? ' kB' : ' ms';
  const shown = (v) => (k.endsWith('Bytes') ? Math.round(v / 1024) : v);
  console.log(`${k.padEnd(16)} median ${String(shown(median(xs))).padStart(6)}${unit}   runs ${xs.map(shown).join(', ')}`);
}
