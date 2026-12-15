#!/usr/bin/env node
/**
 * A device a simulated reader can use, on any of the setups in the user testing plan: the built app in
 * Playwright's Chromium, emulating a phone, tablet or laptop, driven by plain HTTP requests so that an agent
 * that sees only screenshots can use it as a person would. Unlike simulated-reader.mjs (one phone, a test
 * book already open), the reader starts as a brand-new visitor on the start screen, with the first-time tips.
 *
 *   node e2e/simulated-reader-setups.mjs --app http://127.0.0.1:4173/hilight/ --port 9401 --out <dir>
 *     --setup iphone-15 --language es [--theme light|sepia|dark]
 *
 * Wiktionary cannot be reached from the cloud, so every lookup is answered by a stand-in dictionary
 * ("test meaning of ..."): the words in a definition are not part of the test.
 *
 * Requests (GET, numbers in CSS pixels of the screen); each action answers with the path of a screenshot:
 *   /tap?x=&y=               a finger tap (a mouse click on a laptop)
 *   /hold?x=&y=&ms=700       held still, then lifted (mouse button held on a laptop)
 *   /slide?x1=&y1=&x2=&y2=   put down and moved at once (a mouse drag on a laptop)
 *   /holdslide?x1=&y1=&x2=&y2=  held for half a second, then moved
 *   /down?x=&y=&ms=700, /move?x=&y=, /up   a finger kept down, moved, lifted
 *   /rightclick?x=&y=        laptop only
 *   /scroll?x=&y=&dy=        a mouse wheel (laptop) or a vertical swipe (touch)
 *   /type?text=              typing on the keyboard
 *   /key?k=                  one key, by Playwright's name (Enter, ArrowRight, Escape, ...)
 *   /reopen                  the app closed and opened again later, from the same link
 *   /upload?x=&y=&path=      tap or click there and choose that file (paths joined by commas) in the file picker that opens
 *   /shot, /zoom?x=&y=&w=&h=, /task?n=&note=, /say?text=, /done
 * For the experimenter: /state (saved words and phrases), /info (the setup), /eval?js= (an expression in the page).
 *   --reduced-motion and --more-contrast ask the browser to report those accessibility wishes.
 *
 * Life over time (round R20): a reader can start with months of use already on the device, at a later date.
 *   --storage <file>   start from a saved browser state (localStorage and IndexedDB), made by
 *                      e2e/seed-reader-state.mjs from a backup file, so the reader has their words, books and practice
 *   --date <ISO date>  the device's clock starts at that date and runs on from there
 * And for the experimenter, between a reader's sessions:
 *   /later?days=       the app is closed, that many days pass on the clock, and it is opened again
 *   /network?on=0|1    the signal is lost (0) or comes back (1), mid-session
 *   /savestate?path=   save this browser's state to a file, for a second device or a later run
 *   /wipe              everything the site stored is gone (Safari's 7-day rule, a cleared browser), and it opens again
 * A file the app saves (a backup) lands in <out>/downloads/, where /upload can choose it later.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
const { devices } = playwright;

const SETTLE_MS = 700;
const SLIDE_STEPS = 12;

/**
 * The setups from the plan. Chromium stands in for the phones and tablet (sizes, touch); the laptop Safari and
 * Firefox setups need Playwright's WebKit and Firefox (npx playwright install webkit firefox), which the cloud
 * does not have. Real iOS Safari is tried in Xcode's iOS Simulator instead.
 */
const SETUPS = {
  'iphone-se': { device: 'iPhone SE (3rd gen)' },
  'iphone-15': { device: 'iPhone 15' },
  'iphone-pro-max-landscape': { device: 'iPhone 15 Pro Max landscape' },
  // Added to the home screen, the app has the whole screen: no Safari bars.
  'iphone-home-screen': { device: 'iPhone 15', standalone: true, viewport: { width: 393, height: 852 } },
  'ipad-portrait': { device: 'iPad (gen 11)' },
  android: { device: 'Pixel 7' },
  'laptop-chrome': { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  'laptop-safari': { engine: 'webkit', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  'laptop-firefox': { engine: 'firefox', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
};

const LANGUAGE_NAMES = { es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', ja: 'Japanese', nb: 'Norwegian', sv: 'Swedish', da: 'Danish', nl: 'Dutch', pt: 'Portuguese', pl: 'Polish', fi: 'Finnish', zh: 'Chinese', ko: 'Korean' };

function options() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const setup = value('--setup', 'iphone-15');
  if (!SETUPS[setup]) throw new Error(`unknown setup ${setup}: one of ${Object.keys(SETUPS).join(', ')}`);
  return { app: value('--app'), port: Number(value('--port', '9401')), out: value('--out'), setup, language: value('--language', 'es'), theme: value('--theme', 'light'), reducedMotion: args.includes('--reduced-motion'), moreContrast: args.includes('--more-contrast'), storage: value('--storage'), date: value('--date') };
}

function contextOptions({ setup, language, theme, reducedMotion, moreContrast, storage }) {
  const { device, standalone, engine, ...custom } = SETUPS[setup];
  const base = device ? { ...devices[device], ...custom } : custom;
  return { ...base, ...(storage ? { storageState: storage } : {}), deviceScaleFactor: 1, locale: 'en-GB', colorScheme: theme === 'dark' ? 'dark' : 'light', extraHTTPHeaders: { 'Accept-Language': `en-GB,${language};q=0.9` }, standalone, reducedMotion: reducedMotion ? 'reduce' : 'no-preference', contrast: moreContrast ? 'more' : 'no-preference' };
}

/** A stand-in for Wiktionary's definition API: every word has one short made-up meaning. */
function dictionaryAnswer(url, language) {
  const word = decodeURIComponent(url.pathname.split('/').pop() ?? '');
  if (!url.pathname.includes('/page/definition/')) return { status: 404, body: { title: 'Not found.' } };
  const entry = { partOfSpeech: 'Noun', language: LANGUAGE_NAMES[language] ?? language, definitions: [{ definition: `test meaning of “${word}”`, examples: [] }] };
  return { status: 200, body: { [language]: [entry] } };
}

/** Whether the device has a signal (see /network): the stand-in dictionary answers only when it has. */
const signal = { on: true };

async function routeNetwork(context, { app, language }) {
  const origin = new URL(app).origin;
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.hostname.endsWith('wiktionary.org')) {
      if (!signal.on) return route.abort('internetdisconnected');
      const { status, body } = dictionaryAnswer(url, language);
      return route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
    }
    return route.abort('blockedbyclient');
  });
}

async function initScript(context, { language, theme, standalone }) {
  await context.addInitScript(
    ({ language, theme, standalone }) => {
      Object.defineProperty(navigator, 'languages', { get: () => ['en-GB', language] });
      try {
        if (theme === 'sepia' && localStorage.getItem('hilight-theme') === null) localStorage.setItem('hilight-theme', 'sepia');
      } catch {}
      if (standalone) {
        Object.defineProperty(navigator, 'standalone', { get: () => true });
        const original = window.matchMedia.bind(window);
        window.matchMedia = (query) => {
          if (!/display-mode/.test(query)) return original(query);
          const matches = /standalone/.test(query);
          return { matches, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false };
        };
      }
    },
    { language, theme, standalone },
  );
}

/** Saved words and phrases, read from the app's databases. */
function readState(page) {
  return page.evaluate(async () => {
    // Only databases the app has made: an open by name alone would create an empty one, which the app's own open
    // (same version, no upgrade) would then take as made, without its stores.
    const made = new Set((await indexedDB.databases()).map((db) => db.name));
    const dump = (name) =>
      new Promise((resolve) => {
        if (!made.has(name)) return resolve(null);
        const request = indexedDB.open(name);
        request.onerror = () => resolve(null);
        request.onsuccess = async () => {
          const db = request.result;
          const out = {};
          for (const store of db.objectStoreNames) {
            out[store] = await new Promise((done) => {
              const all = db.transaction(store).objectStore(store).getAll();
              all.onsuccess = () => done(all.result);
              all.onerror = () => done(null);
            });
          }
          db.close();
          resolve(out);
        };
      });
    const rows = (db) => Object.values(db ?? {}).flat().filter((row) => row && typeof row === 'object');
    const words = rows(await dump('hilight-vocab')).filter((row) => 'word' in row && 'level' in row).map(({ word, level }) => ({ word, level }));
    const phrases = rows(await dump('hilight-phrases')).filter((row) => 'text' in row).map(({ text, level }) => ({ text, level }));
    return { words, phrases };
  });
}

/** Touch through the DevTools protocol, so that a finger can be held and moved (Playwright only taps). */
class Finger {
  constructor(cdp) {
    this.cdp = cdp;
    this.at = null;
  }
  async down(x, y) {
    this.at = { x, y };
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  }
  async moveTo(x, y) {
    const from = this.at;
    for (let i = 1; i <= SLIDE_STEPS; i++) {
      this.at = { x: from.x + ((x - from.x) * i) / SLIDE_STEPS, y: from.y + ((y - from.y) * i) / SLIDE_STEPS };
      await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [this.at] });
      await sleep(16);
    }
  }
  async up() {
    this.at = null;
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
}

/** One input device: a finger on touch screens, the mouse and keys on a laptop. */
function pointer(page, cdp, touch) {
  const finger = new Finger(cdp);
  const mouse = page.mouse;
  return {
    down: async (x, y) => (touch ? finger.down(x, y) : (await mouse.move(x, y), mouse.down())),
    moveTo: async (x, y) => (touch ? finger.moveTo(x, y) : mouse.move(x, y, { steps: SLIDE_STEPS })),
    up: async () => (touch ? finger.up() : mouse.up()),
    isDown: () => (touch ? finger.at !== null : false),
  };
}

async function openApp(browser, opts) {
  const { standalone, ...context } = contextOptions(opts);
  const ctx = await browser.newContext(context);
  await routeNetwork(ctx, opts);
  await initScript(ctx, { ...opts, standalone });
  return { ctx, touch: Boolean(context.hasTouch) };
}

/** A new tab on the app; `cdp` (for held and moved fingers) only in Chromium, the one engine that needs it. */
async function newTab(ctx, app, engine, downloads) {
  const page = await ctx.newPage();
  // A saved file goes where the reader's Files app would keep it.
  page.on('download', (download) => void download.saveAs(join(downloads, download.suggestedFilename())).catch(() => {}));
  await page.goto(app, { waitUntil: 'load' });
  return { page, cdp: engine === 'chromium' ? await ctx.newCDPSession(page) : null };
}

async function main() {
  const opts = options();
  mkdirSync(opts.out, { recursive: true });
  const logFile = join(opts.out, 'actions.jsonl');
  const downloads = join(opts.out, 'downloads');
  mkdirSync(downloads, { recursive: true });
  const engine = SETUPS[opts.setup].engine ?? 'chromium';
  const browser = await playwright[engine].launch();
  const { ctx, touch } = await openApp(browser, opts);
  // The clock starts at --date and runs on (timers are not paused).
  let clockInstalled = false;
  if (opts.date) {
    await ctx.clock.install({ time: new Date(opts.date) });
    clockInstalled = true;
  }
  let { page, cdp } = await newTab(ctx, opts.app, engine, downloads);
  let input = pointer(page, cdp, touch);
  let shots = 0;
  let task = 0;
  const log = (entry) => appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), task, ...entry })}\n`);
  const viewport = () => page.viewportSize();

  async function shot(clip = null) {
    await sleep(SETTLE_MS);
    const path = join(opts.out, `shot-${String(++shots).padStart(3, '0')}.png`);
    await page.screenshot({ path, clip: clip ?? { x: 0, y: 0, ...viewport() } });
    return path;
  }

  async function press(q, holdMs) {
    await input.down(q.x, q.y);
    await sleep(holdMs);
    await input.up();
  }

  async function slide(q, holdMs) {
    await input.down(q.x1, q.y1);
    if (holdMs) await sleep(holdMs);
    await input.moveTo(q.x2, q.y2);
    await input.up();
  }

  async function scroll(q) {
    const x = q.x ?? viewport().width / 2;
    const y = q.y ?? viewport().height / 2;
    if (!touch) {
      await page.mouse.move(x, y);
      return page.mouse.wheel(0, q.dy ?? 400);
    }
    return slide({ x1: x, y1: y, x2: x, y2: y - (q.dy ?? 400) }, 0);
  }

  async function reopen() {
    await page.close();
    ({ page, cdp } = await newTab(ctx, opts.app, engine, downloads));
    input = pointer(page, cdp, touch);
  }

  /** Closed, `days` pass, opened again: the clock moves on from the app's own "now" while the app is shut. */
  async function later(q) {
    const now = await page.evaluate(() => Date.now());
    await page.close();
    const then = new Date(now + Number(q.days ?? 1) * 24 * 60 * 60 * 1000);
    if (clockInstalled) await ctx.clock.setSystemTime(then);
    else {
      await ctx.clock.install({ time: then });
      clockInstalled = true;
    }
    ({ page, cdp } = await newTab(ctx, opts.app, engine, downloads));
    input = pointer(page, cdp, touch);
  }

  /** Everything the site stored is cleared, as Safari does after seven days without a visit, then the app opens again. */
  async function wipe() {
    await page.evaluate(async () => {
      localStorage.clear();
      sessionStorage.clear();
      for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name);
      for (const key of await caches.keys()) await caches.delete(key);
      for (const r of (await navigator.serviceWorker?.getRegistrations()) ?? []) await r.unregister();
    });
    await page.close();
    await ctx.clearCookies();
    ({ page, cdp } = await newTab(ctx, opts.app, engine, downloads));
    input = pointer(page, cdp, touch);
  }

  async function network(q) {
    signal.on = Number(q.on) === 1;
    await ctx.setOffline(!signal.on);
  }

  const actions = {
    later,
    network,
    wipe,
    tap: (q) => (touch ? page.touchscreen.tap(q.x, q.y) : page.mouse.click(q.x, q.y)),
    hold: (q) => press(q, q.ms ?? 700),
    slide: (q) => slide(q, 0),
    holdslide: (q) => slide(q, 550),
    down: async (q) => {
      await input.down(q.x, q.y);
      await sleep(Math.max(0, (q.ms ?? 700) - SETTLE_MS));
    },
    move: (q) => input.moveTo(q.x, q.y),
    up: () => input.up(),
    rightclick: (q) => page.mouse.click(q.x, q.y, { button: 'right' }),
    scroll,
    type: (q) => page.keyboard.type(String(q.text ?? ''), { delay: 30 }),
    key: (q) => page.keyboard.press(String(q.k)),
    reopen,
    upload: async (q) => {
      const chooser = page.waitForEvent('filechooser', { timeout: 5000 });
      await (touch ? page.touchscreen.tap(q.x, q.y) : page.mouse.click(q.x, q.y));
      await (await chooser).setFiles(String(q.path).split(','));
    },
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const q = Object.fromEntries([...url.searchParams].map(([k, v]) => [k, /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v]));
    const name = url.pathname.slice(1);
    const answer = (status, body) => {
      response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(typeof body === 'string' ? `${body}\n` : `${JSON.stringify(body, null, 1)}\n`);
    };
    try {
      if (actions[name]) {
        await actions[name](q);
        const path = await shot();
        log({ action: name, ...q, shot: path });
        return answer(200, path);
      }
      if (name === 'shot') return answer(200, await shot());
      if (name === 'zoom') return answer(200, await shot({ x: q.x, y: q.y, width: q.w, height: q.h }));
      if (name === 'task') {
        task = q.n;
        log({ action: 'task', note: q.note ?? '', state: await readState(page) });
        return answer(200, `task ${task} started`);
      }
      if (name === 'say') {
        log({ action: 'say', text: q.text ?? '' });
        return answer(200, 'noted');
      }
      if (name === 'state') return answer(200, await readState(page));
      if (name === 'savestate') {
        await ctx.storageState({ path: String(q.path), indexedDB: true });
        return answer(200, `saved ${q.path}`);
      }
      if (name === 'clock') return answer(200, await page.evaluate(() => new Date().toString()));
      if (name === 'eval') return answer(200, await page.evaluate(String(q.js)));
      if (name === 'info') return answer(200, { setup: opts.setup, language: opts.language, theme: opts.theme, touch, screen: viewport() });
      if (name === 'done') {
        log({ action: 'done', state: await readState(page) });
        return answer(200, 'thank you');
      }
      return answer(404, 'unknown request');
    } catch (error) {
      log({ action: name, error: String(error) });
      return answer(500, String(error));
    }
  });
  server.listen(opts.port, '127.0.0.1', () => console.log(`${opts.setup} on http://127.0.0.1:${opts.port}/, log ${logFile}`));
  const stop = async () => {
    server.close();
    await browser.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

await main();
