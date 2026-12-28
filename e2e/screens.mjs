#!/usr/bin/env node
/**
 * Screenshots of every screen state, for a design review: the built app in
 * headless Chrome, driven with the e2e library (lib/page.mjs), at phone size
 * (375 × 812, scale 2, touch) and desktop size (1280 × 800, scale 1).
 *
 *   npm run screens -- [--out <dir>] [--book-es <epub>] [--book-ja <epub>] [--book-zh <epub>] [--book-ar <epub>]
 *                      [--live-dictionary] [--no-fonts] [--reuse] [--only <scene,...>] [--sizes phone,desktop]
 *                      (--sizes also takes phone-390, phone-landscape, tablet, desktop-narrow, desktop-1024: the in-between sizes, never in the default run)
 *                      [--theme light|sepia|dark] [--contrast more|less] [--forced-colors]
 *
 * --out              where to write (default e2e/.artifacts/screens): <out>/phone/, <out>/desktop/, <out>/index.md
 * --book-xx          a real epub for that language's states, read where it is; else the generated test books
 * --live-dictionary  let the lookups of the states go to en.wiktionary.org (one at a time); else canned answers
 * --no-fonts         answer Google Fonts with nothing (the fallback typefaces), as the tests do, for runs to compare pixel by pixel
 * --reuse            serve the last e2e build (e2e/.artifacts/build) without building
 * --only             only these scenes (see SCENES), for trying one out
 * --sizes            only these sizes; the default is phone and desktop. iphone-home: as opened from the Home Screen. In between: phone-landscape (667 × 375), tablet (768 × 1024),
 *                     desktop-narrow (900 × 700), desktop-1024 (1024 × 768). Their scenes are the phone's (phone-landscape) or the desktop's
 * --theme            the colour scheme, stored before the app loads; else System, which is light in headless Chrome
 * --contrast         emulate prefers-contrast (more or less)
 * --forced-colors    emulate forced-colors: active (Windows high contrast)
 * --top-blur         on touch sizes, keep the top 24 px clear as the iPhone Home Screen app does (base.css --top-blur)
 * --css              a style sheet laid over the app's own, after it loads: for trying out a look on the real screens
 * --styles           beside each picture, a .styles.json of every element's computed style (and its ::before and ::after),
 *                     for compare-styles.mjs: proves a change to the style files changes no rule that applies
 * --reach            beside the pictures, reach.json: every control a reader can press and its box (e2e/lib/reach.mjs),
 *                     for tools/reach-report.mjs
 * --spacing          beside the pictures, spacing.json: the space above every Close and step back (e2e/lib/spacing.mjs)
 * --fit              beside the pictures, fit.json: every place where content does not fit its space (e2e/lib/fit.mjs),
 *                     for tools/fit-report.mjs
 * --faces            beside the pictures, faces.json: the typeface that drew each visible piece of text (e2e/lib/fonts-used.mjs),
 *                     for e2e/lib/fonts-used.mjs fontProblem
 * --text-size        the book's text size (12 to 32), stored before the app loads
 * --text-zoom        the phone's own larger text or the browser's text zoom, as a percentage of the root font (150, 200)
 *
 * Google Fonts are let through unless --no-fonts: the real typeface is the point of the review.
 * A state that cannot be reached is skipped and listed with the reason in index.md.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Connection } from './lib/cdp.mjs';
import { findChrome, launchChrome } from './lib/chrome.mjs';
import { Page } from './lib/page.mjs';
import { openCopies, openSettingsAt, turnSettingsTo } from './lib/settings.mjs';
import { writeBooks } from './fixtures/books.mjs';
import { writeFullBook } from './fixtures/full-book.mjs';
import { closeAll, mainScroller, PLACES, scrollBy } from './lib/full-reader.mjs';
import { BOTH, CATALOG, catalogFileName, statesUnaccountedFor } from './screens-catalog.mjs';
import { fitProblems } from './lib/fit.mjs';
import { fontsUsed } from './lib/fonts-used.mjs';
import { controlsOnPage } from './lib/reach.mjs';
import { STEPS_SCENES } from './lib/steps-scenes.mjs';
import { lastButtonSpaces } from './lib/spacing.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(E2E, '..');
// HILIGHT_BUILD_DIR lets several runs build side by side without overwriting each other's files.
const BUILD = process.env.HILIGHT_BUILD_DIR || join(E2E, '.artifacts', 'build');
const BASE = '/hilight/';
const SCENE_TIMEOUT_MS = 180_000;
/** The Chinese and Japanese language pack are large files: their download and start may take a while. */
const ANALYSER_TIMEOUT_MS = 150_000;

// ─── Arguments ─────────────────────────────────────────────────────────

function parseArgs(argv) {
  const options = { out: join(E2E, '.artifacts', 'screens'), books: {}, live: false, fonts: true, reuse: false, only: null, sizes: null, theme: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--out') options.out = resolve(value());
    else if (/^--book-(es|ja|zh|ar)$/.test(arg)) options.books[arg.slice(7)] = resolve(value());
    else if (arg === '--live-dictionary') options.live = true;
    else if (arg === '--no-fonts') options.fonts = false;
    else if (arg === '--reuse') options.reuse = true;
    else if (arg === '--only') options.only = value().split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--sizes') options.sizes = value().split(',');
    else if (arg === '--contrast') options.contrast = value();
    else if (arg === '--forced-colors') options.forcedColors = true;
    else if (arg === '--top-blur') options.topBlur = true;
    else if (arg === '--styles') options.styles = true;
    else if (arg === '--spacing') options.spacing = true;
    else if (arg === '--fit') options.fit = true;
    else if (arg === '--faces') options.faces = true;
    else if (arg === '--reach') options.reach = true;
    else if (arg === '--text-size') options.textSize = Number(value());
    else if (arg === '--text-zoom') options.textZoom = Number(value());
    else if (arg === '--css') options.css = readFileSync(resolve(value()), 'utf8');
    else if (arg === '--theme') {
      options.theme = value();
      if (!['light', 'sepia', 'dark'].includes(options.theme)) throw new Error('--theme: light, sepia or dark');
    }
    else throw new Error(`unknown argument ${arg}`);
  }
  for (const [lang, path] of Object.entries(options.books)) if (!existsSync(path)) throw new Error(`--book-${lang}: no file at ${path}`);
  return options;
}

// ─── What is captured ──────────────────────────────────────────────────

const SIZES = {
  phone: { width: 375, height: 812, mobile: true, label: 'Phone, 375 × 812 CSS px at scale 2, touch' },
  'phone-320': { width: 320, height: 568, mobile: true, like: 'phone', extra: true, label: 'Small phone, 320 × 568 CSS px at scale 2, touch' },
  'phone-390': { width: 390, height: 844, mobile: true, like: 'phone', extra: true, label: 'Phone, 390 × 844 CSS px at scale 2, touch' },
  // As opened from the Home Screen of an iPhone 15: the page stands under the status bar, the top 24 px are kept clear
  // (base.css --top-blur), and the app stays above the bar at the foot of the glass (34 px).
  'iphone-home': { width: 393, height: 793, mobile: true, like: 'phone', extra: true, homeScreen: true, label: 'iPhone 15 from the Home Screen, 393 × 793 CSS px at scale 2, touch' },
  desktop: { width: 1280, height: 800, mobile: false, label: 'Desktop, 1280 × 800 at scale 1, mouse' },
  // The sizes in between (story 23.7), only with --sizes. `like` says which of the two sets of scenes they run: the
  // phone's (it has the phone-only scenes) or the desktop's (it has the reference pane).
  'phone-landscape': { width: 667, height: 375, mobile: true, like: 'phone', extra: true, label: 'Phone on its side, 667 × 375 at scale 2, touch' },
  ipad: { width: 820, height: 1180, mobile: true, like: 'desktop', extra: true, label: 'iPad upright, 820 × 1180 at scale 2, touch' },
  tablet: { width: 768, height: 1024, mobile: true, like: 'desktop', extra: true, label: 'Tablet upright, 768 × 1024 at scale 2, touch' },
  'desktop-narrow': { width: 900, height: 700, mobile: false, like: 'desktop', extra: true, label: 'Narrow desktop window, 900 × 700 at scale 1, mouse' },
  'desktop-1024': { width: 1024, height: 768, mobile: false, like: 'desktop', extra: true, label: 'Small desktop, 1024 × 768 at scale 1, mouse' },
};
/** The set of scenes a size runs: phone or desktop. */
const family = (size) => SIZES[size].like ?? size;
const CATALOG_INDEX = new Map(CATALOG.map(([key], i) => [key, i]));

// ─── Build and serve (as run.mjs does) ─────────────────────────────────

function viteBin() {
  const bin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(bin)) throw new Error('node_modules/vite is missing: run npm install first.');
  return bin;
}

function build() {
  const started = Date.now();
  const result = spawnSync(process.execPath, [viteBin(), 'build', '--outDir', BUILD, '--emptyOutDir', '--logLevel', 'warn'], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`vite build failed:\n${result.stdout}\n${result.stderr}`);
  console.log(`Built the app in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

async function startPreview(port) {
  const url = `http://127.0.0.1:${port}${BASE}`;
  const child = spawn(process.execPath, [viteBin(), 'preview', '--outDir', BUILD, '--port', String(port), '--strictPort', '--host', '127.0.0.1', '--bypass-lock'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const deadline = Date.now() + 20_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`vite preview exited:\n${output}`);
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    if (Date.now() > deadline) throw new Error(`vite preview did not answer at ${url}:\n${output}`);
    await sleep(100);
  }
  return { url, origin: `http://127.0.0.1:${port}`, kill: () => child.exitCode === null && child.kill('SIGKILL'), stop: () => child.exitCode === null && child.kill('SIGTERM') };
}

function withTimeout(promise, ms, what) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000} s`)), ms);
    }),
  ]);
}

// ─── Page helpers ──────────────────────────────────────────────────────

/** Wait for fonts, images and finite animations, then two frames, so that a capture shows the settled screen. */
/**
 * Every element's computed style in the page (open shadow roots included), keyed by its place in the tree, with its
 * ::before and ::after when they have content. Runs in the page. Values that follow the clock or the pointer are left
 * out: animations and transitions in flight.
 */
function computedStyles() {
  const SKIP = /^(animation|transition)/;
  const styleOf = (element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    if (pseudo && (style.content === 'none' || style.content === 'normal')) return null;
    const out = {};
    for (const name of style) if (!SKIP.test(name)) out[name] = style.getPropertyValue(name);
    return out;
  };
  // Most elements share their style with many others (the words of a book): each style is kept once, by number.
  const styles = [];
  const numbers = new Map();
  const elements = {};
  const keep = (key, style) => {
    const text = JSON.stringify(style);
    if (!numbers.has(text)) {
      numbers.set(text, styles.length);
      styles.push(style);
    }
    elements[key] = numbers.get(text);
  };
  const walk = (root, path) => {
    [...root.children].forEach((element, i) => {
      const here = `${path}/${element.localName}${element.id ? '#' + element.id : ''}[${i}]`;
      keep(here, styleOf(element, null));
      for (const pseudo of ['::before', '::after']) {
        const style = styleOf(element, pseudo);
        if (style) keep(here + pseudo, style);
      }
      if (element.shadowRoot) walk(element.shadowRoot, here + '/#shadow');
      walk(element, here);
    });
  };
  walk(document, '');
  return { styles, elements };
}

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const root = window.__e2e.root();
    const images = [...document.images, ...(root ? root.querySelectorAll('img, image') : [])].filter((i) => i instanceof HTMLImageElement && !i.complete);
    const loaded = Promise.all(images.map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })));
    await Promise.race([loaded, new Promise((r) => setTimeout(r, 5000))]);
    const deadline = Date.now() + 3000;
    for (;;) {
      const running = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
      if (running.length === 0 || Date.now() > deadline) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/** Open an epub through the app's file input and wait until it is shown; its first section may be a cover with no words. */
async function openBook(page, path) {
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
  await waitForOpenBook(page);
}

async function waitForOpenBook(page, timeout = 30_000) {
  await page.waitFor(() => {
    const area = document.querySelector('#upload-area');
    return area?.classList.contains('hidden') && !window.__e2e.busy() && document.querySelector('#book-title')?.textContent;
  }, { timeout, message: 'the book open' });
  await pause(page, 300);
}

const pause = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** Close whatever is open over the reader: menu, popup (the word-by-word mode), dialog, panel, focus mode. */
async function calm(page) {
  for (let i = 0; i < 4; i++) {
    const open = await page.evaluate(() => ({
      popup: window.__e2e.popup() !== null,
      modal: document.querySelector('.modal') !== null,
      panel: document.querySelector('#toc-panel.open, #vocab-panel.open') !== null,
      menu: document.querySelector('#desk') !== null,
    }));
    if (!Object.values(open).some(Boolean)) break;
    await page.key('Escape');
    await pause(page, 150);
  }
  if (await page.evaluate(() => document.querySelector('#ref-pane') !== null)) await page.clickButton('Close reference', { within: '#ref-pane' });
}

async function openMenuItem(page, name) {
  // Whatever an earlier step left open (a word's panel, a place) would take the menu's first press.
  await calm(page);
  // Right after a reload the first press can land before the bottom bar is ready: one more try.
  await page.openDesk().catch(async () => {
    await calm(page);
    await page.openDesk();
  });
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk open' });
  await page.clickButton(name, { within: '#desk' });
}

/** The names of the contents entries, without what a row says beside the name ("2 pages left"), which changes as the book is read. */
async function contentsLabels(page) {
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'the contents panel with entries' });
  const labels = await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link .toc-name')].map((name) => name.textContent.replace(/\s+/g, ' ').trim()));
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'the contents panel closed' });
  return labels;
}

async function chooseEntry(page, index) {
  // A word's sheet left open covers the footline that leads to Contents.
  await closePopup(page);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'the contents panel with entries' });
  await page.evaluate((i) => {
    const link = document.querySelectorAll('#toc-panel .toc-link')[i];
    link.scrollIntoView({ block: 'center' });
  }, index);
  await pause(page, 100);
  const rect = await page.evaluate((i) => window.__e2e.rect(document.querySelectorAll('#toc-panel .toc-link')[i]), index);
  await page.click(rect.x, rect.y);
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 15_000, message: 'the chosen section shown' });
  // On a desktop Contents stays open beside the page after a choice; Escape closes it.
  if (await page.evaluate(() => document.querySelector('#toc-panel.open') !== null)) {
    await page.key('Escape');
    await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'the contents panel closed' });
  }
  await pause(page, 300);
}

/**
 * Words of the section shown that stand in paragraphs of running text (60
 * characters or more), so that a list such as a book's own contents page does
 * not count as prose.
 */
const sectionWords = (page) =>
  page.evaluate(() => {
    const h = window.__e2e;
    // A paragraph has sentence punctuation; a list of chapter names has none.
    const prose = (text) => text.trim().length >= 60 && (text.match(/[.,;:!?。，、！？；：]/g) ?? []).length >= 3;
    const blocks = [...h.content().querySelectorAll('p, div')].filter((b) => !b.querySelector('p, div') && prose(b.textContent));
    return h.words().filter((w) => blocks.some((b) => b.contains(w))).length;
  });

/**
 * Go to the first contents entry whose section is running prose (at least
 * minWords words in paragraphs), at its top. Returns that entry's label.
 */
async function goToProse(page, minWords) {
  const labels = await contentsLabels(page);
  let best = { index: -1, words: 0 };
  for (let i = 0; i < Math.min(labels.length, 8); i++) {
    await chooseEntry(page, i);
    const words = await sectionWords(page);
    if (process.env.SCREENS_DEBUG) console.log(`    contents entry ${i} "${labels[i]}": ${words} words`);
    if (words >= minWords) return labels[i];
    if (words > best.words) best = { index: i, words };
  }
  if (best.index >= 0) await chooseEntry(page, best.index);
  return labels[best.index] ?? null;
}

/**
 * Set about a third of the word spans on screen to known (the most frequent
 * words of the section, as a reader would know them) and a few to learning,
 * by tapping them as a reader does.
 */
async function mixStatuses(page) {
  const plan = await page.evaluate(() => {
    const h = window.__e2e;
    const all = h.words();
    const frequency = new Map();
    for (const s of all) frequency.set(s.dataset.word, (frequency.get(s.dataset.word) ?? 0) + 1);
    const visible = all.filter((s) => h.inView(s) && s.dataset.name === undefined && s.dataset.level === '0');
    const onScreen = new Map();
    for (const s of visible) onScreen.set(s.dataset.word, (onScreen.get(s.dataset.word) ?? 0) + 1);
    const byFrequency = [...onScreen.keys()].sort((a, b) => frequency.get(b) - frequency.get(a));
    const known = [];
    let covered = 0;
    for (const w of byFrequency) {
      if (covered >= visible.length / 3) break;
      known.push(w);
      covered += onScreen.get(w);
    }
    // A few learning words from the middle of the rest, longer ones, so that they are seen.
    const rest = byFrequency.filter((w) => !known.includes(w) && w.length >= 4);
    const learning = rest.filter((_, i) => i % Math.max(1, Math.floor(rest.length / 5)) === 2).slice(0, 4);
    return { known, learning, visible: visible.length };
  });
  // On a phone a tap opens the word's panel (a new reader's settings since 7 Dec) and its level button sets the level.
  // With a mouse a click moves the word on itself: once to Learning, again to Known (Help, Tips).
  const LEVEL_IDS = { Learning: '1', Known: '2' };
  const levelOf = (w) => page.evaluate((x) => window.__e2e.words().find((s) => s.dataset.word === x)?.dataset.level ?? null, w);
  const mark = async (word, levelName) => {
    for (let i = 0; i < 3 && (await levelOf(word)) !== LEVEL_IDS[levelName]; i++) {
      const target = await page.evaluate((w) => {
        const h = window.__e2e;
        const s = h.words().find((x) => x.dataset.word === w && h.inView(x));
        return s ? h.rect(s) : null;
      }, word);
      if (!target) return;
      const before = await levelOf(word);
      await page.click(target.x, target.y);
      const what = await page
        .waitFor((w, l) => (window.__e2e.popup() !== null ? 'panel' : window.__e2e.words().find((x) => x.dataset.word === w)?.dataset.level !== l ? 'moved' : null), { timeout: 3000, message: `"${word}" opened or moved` }, word, before)
        .catch(() => null);
      if (what === 'panel') {
        await page.clickButton(levelName, { within: '.hl-popup' }).catch(() => {});
        await page.waitFor((w, l) => window.__e2e.words().find((x) => x.dataset.word === w)?.dataset.level === l || null, { timeout: 3000, message: `"${word}" marked` }, word, LEVEL_IDS[levelName]).catch(() => {});
      }
      if (await page.evaluate(() => window.__e2e.popup() !== null)) {
        await page.key('Escape');
        await page.waitFor(() => window.__e2e.popup() === null, { timeout: 3000, message: 'the panel closed' }).catch(() => {});
      }
      if (what === null) return;
    }
  };
  for (const w of plan.known) await mark(w, 'Known');
  for (const w of plan.learning) await mark(w, 'Learning');
  return plan;
}

/** Long-press a word (scrolled to the middle of the screen) and wait for its looked-up panel, the low panel (Ane, 10 Dec). */
async function openPopup(page, text, { nth = 0 } = {}) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  if (!rect) return null;
  await pause(page, 200);
  const fresh = await page.wordRect(text, nth);
  await page.longPress(fresh.x, fresh.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the popup for "${text}"` });
  await waitForLookup(page);
  return fresh;
}

async function waitForLookup(page) {
  await page.waitFor(() => {
    const p = window.__e2e.popup();
    return p && !p.querySelector('.hl-popup-loading');
  }, { timeout: 30_000, message: 'the lookup finished' });
  await pause(page, 150);
}

async function closePopup(page) {
  if (!(await page.evaluate(() => window.__e2e.popup() !== null))) return;
  // The panel's own Close where it shows one; else Escape, which every panel takes (the low panel may have no Close).
  if (await page.evaluate(() => window.__e2e.button('Close', '.hl-popup') !== null)) await page.clickButton('Close', { within: '.hl-popup' });
  else await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

/** Turn a switch in Settings on or off, through the desk, and close Settings. */
async function setSwitch(page, label, on) {
  await page.openDesk();
  await page.clickButton('Settings', { within: '#desk' });
  const row = await page.waitFor((l) => {
    const input = [...document.querySelectorAll('.modal input.tick-box')].find((s) => s.labels?.[0]?.textContent.trim() === l);
    input?.scrollIntoView({ block: 'center' });
    return input ? { ...window.__e2e.rect(input), checked: input.checked } : null;
  }, { message: `the "${label}" switch in Settings` }, label);
  if (row.checked !== on) await page.click(row.x, row.y);
  await page.waitFor((l, want) => [...document.querySelectorAll('.modal input.tick-box')].find((s) => s.labels?.[0]?.textContent.trim() === l).checked === want, { message: `"${label}" ${on ? 'on' : 'off'}` }, label, on);
  await page.clickButton('Close', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
}

/** The first word of the list that is in the section shown. */
async function firstPresent(page, words) {
  return page.evaluate((list) => list.find((w) => window.__e2e.words(w).length > 0) ?? null, words);
}

/** Scroll the scrollable element inside `selector` and capture each screenful: returns notes per part. */
async function scrollThrough(page, selector, max = 8) {
  const parts = [];
  for (let part = 0; part < max; part++) {
    const state = await page.evaluate((sel, i) => {
      const within = document.querySelector(sel);
      const el = [within, ...within.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      if (!el) return { done: i > 0, headings: [] };
      if (i > 0) {
        const before = el.scrollTop;
        el.scrollTop = before + el.clientHeight - 48;
        if (el.scrollTop <= before + 1) return { done: true };
      }
      const box = el.getBoundingClientRect();
      const headings = [...el.querySelectorAll('h3')].filter((h) => {
        const r = h.getBoundingClientRect();
        return r.top >= box.top - 2 && r.bottom <= box.bottom + 2;
      }).map((h) => h.textContent.trim());
      return { done: false, headings, end: el.scrollTop + el.clientHeight >= el.scrollHeight - 2 };
    }, selector, part);
    if (state.done) break;
    parts.push(state);
    if (state.end) break;
  }
  return parts;
}

// ─── Scenes ────────────────────────────────────────────────────────────

/**
 * Each scene reaches some states and captures them. `ctx.capture(key, options)`
 * writes one file; a scene that throws skips its remaining keys with the error
 * as the reason, and the run goes on with the next scene.
 */
const SCENES = [
  {
    name: 'upload',
    keys: ['upload'],
    async run(page, ctx) {
      await page.goto(ctx.appUrl);
      await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)') && window.__e2e.button('Open a book'), { message: 'the upload screen' });
      await ctx.capture('upload');
    },
  },
  {
    name: 'reading',
    keys: ['reading-top', 'reading-mid'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      await ctx.capture('reading-top', { note: ctx.chapterNote() });
      await page.evaluate(() => {
        const s = window.__e2e.scroller();
        s.scrollTop = (s.scrollHeight - s.clientHeight) * 0.45;
      });
      await pause(page, 300);
      await ctx.capture('reading-mid', { note: ctx.chapterNote() });
    },
  },
  {
    name: 'popups',
    keys: ['popup-senses', 'popup-inflected', 'popup-name', 'popup-fix'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      // A few candidates each, tried in order; a candidate counts when, after its lookup and the steps `open` takes (the
      // Fix step's Definition list), the panel shows what the state is about.
      const tries = async (key, candidates, open, check) => {
        let tried = 0;
        for (const word of candidates) {
          if (tried >= 3) break;
          if (!(await firstPresent(page, [word]))) continue;
          tried++;
          await openPopup(page, word);
          await waitForLookup(page);
          if (open) await open();
          await settle(page);
          if (await page.evaluate(check)) {
            await ctx.capture(key, { note: `"${word}"` });
            return word;
          }
          await closePopup(page);
        }
        ctx.skip(key, `none of the words tried (${candidates.filter((_, i) => i < 8).join(', ')}) gave such a panel in this chapter`);
        return null;
      };
      // The definitions to pick from are one step in: Fix, then Definition (Ane, 10 Dec: the low panel is the only panel).
      const definitions = async () => {
        await page.clickButton('Fix', { within: '.hl-popup' });
        await page.clickButton('Definition', { within: '.hl-popup .fix-tab' });
      };
      await tries('popup-senses', ['casa', 'mano', 'cabeza', 'puerta', 'vez', 'tiempo', 'noche', 'calle', 'cara', 'luz'], definitions, () => window.__e2e.popup().querySelectorAll('.meanings-list .meanings-pick').length >= 2);
      await closePopup(page);
      // A form of another word: the low line says whose ("plural of casa").
      await tries('popup-inflected', ['hablaba', 'dijo', 'miraba', 'estaba', 'tenía', 'pensó', 'vivían', 'quería'], null, () => window.__e2e.popup().querySelector('.word-panel-low-base') !== null);
      await closePopup(page);
      // A word the dictionary does not have offers "This is a name" on Here; its fixes are on the Fix tab.
      const name = await tries('popup-name', ['Tomás', 'Dursley', 'Dumbledore', 'Hagrid', 'Grunnings', 'Privet', 'Petunia', 'Vernon'], null, () => window.__e2e.button('Ignore', '.hl-popup') !== null);
      if (name) {
        // The fixes are a step of their own, opened by the low panel's Fix button. The button must be on screen and
        // pressable, as a reader would press it.
        await closePopup(page);
        await openPopup(page, name);
        const fix = await page.waitFor(() => {
          const button = window.__e2e.popup()?.querySelector('.word-panel-low-fix');
          if (!button) return null;
          const r = button.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return r.width > 0 && r.bottom <= innerHeight && hit !== null && button.contains(hit) ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
        }, { message: "the low panel's Fix button, on screen and uncovered" });
        await page.click(fix.x, fix.y);
        await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix step' });
        await settle(page);
        const inside = await page.evaluate(() => {
          const r = window.__e2e.popup().getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
        });
        await ctx.capture('popup-fix', { note: `"${name}"${inside ? '' : '; the panel reaches past the edge of the screen'}` });
      } else ctx.skip('popup-fix', 'no panel for a name was reached');
      await closePopup(page);
    },
  },
  {
    // The word panel: the low panel, the only one since 10 Dec (Ane), on a phone and a laptop alike; marked; its Fix
    // step's definitions; and a Learning word met again (story R7).
    name: 'word-panel',
    keys: ['panel-low', 'panel-low-marked', 'panel-meanings', 'panel-recall', 'panel-recall-shown'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      const word = await firstPresent(page, ['casa', 'mano', 'cabeza', 'puerta', 'vez', 'tiempo', 'noche']);
      if (!word) {
        for (const key of this.keys) ctx.skip(key, 'none of the words tried is in this chapter');
        return;
      }
      // A panel left open by the book's opening would take the press.
      await closePopup(page);
      {
        await openPopup(page, word);
        await settle(page);
        await ctx.capture('panel-low', { note: `"${word}"` });
        await page.evaluate(() => [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).includes('Learning'))?.click());
        await page.waitFor((w) => window.__e2e.levelsOf(w).includes('1'), { message: 'the word marked Learning' }, word);
        await settle(page);
        await ctx.capture('panel-low-marked', { note: `"${word}" marked Learning, the panel moved on` });
        // Back to Unknown for the scenes after this one (a level has no Undo since 9 Dec).
        await closePopup(page);
        await openPopup(page, word);
        await page.evaluate(() => [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-label') === 'Unknown')?.click());
        await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '0'), { message: 'the word back to Unknown' }, word);
        await closePopup(page);
      }
      // The definitions to pick from: Fix, then Definition.
      await openPopup(page, word);
      await page.clickButton('Fix', { within: '.hl-popup' });
      await page.clickButton('Definition', { within: '.hl-popup .fix-tab' });
      await settle(page);
      await ctx.capture('panel-meanings', { note: `"${word}", Fix › Definition` });
      await closePopup(page);
      await openPopup(page, word);
      await page.evaluate(() => [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent).includes('Learning'))?.click());
      await page.waitFor((w) => window.__e2e.levelsOf(w).includes('1'), { message: 'the word marked Learning' }, word);
      await closePopup(page);
      // Story R7: the word, now Learning, met again in another sentence opens on Recall; Show uncovers it.
      if (await page.evaluate((w) => window.__e2e.words(w).length > 1, word)) {
        await openPopup(page, word, { nth: 1 });
        await settle(page);
        await ctx.capture('panel-recall', { note: `"${word}", Learning, met again` });
        await page.clickButton('Show definition', { within: '.hl-popup' });
        await settle(page);
        await ctx.capture('panel-recall-shown', { note: `"${word}" after Show definition` });
        await closePopup(page);
      } else {
        ctx.skip('panel-recall', `"${word}" is in the chapter once`);
        ctx.skip('panel-recall-shown', `"${word}" is in the chapter once`);
      }
    },
  },
  {
    // The popup while its lookup runs (sprint 23): grey bars in the room of a typical entry. The dictionary's answers are
    // held back in the page, so the popup stays waiting.
    name: 'popup-loading',
    keys: ['popup-loading'],
    async run(page, ctx) {
      // Held back before the book opens: looking up the words on screen in advance (fetch-ahead, PR 1153) would
      // otherwise answer the word first.
      await page.evaluate(() => {
        const orig = window.fetch.bind(window);
        window.fetch = (input, init) => (String(input?.url ?? input).includes('wiktionary.org') ? new Promise(() => {}) : orig(input, init));
      });
      await ctx.ensureBook('es');
      // Words no other scene looks up: an answer (or a miss) already remembered would show at once.
      const word = await firstPresent(page, ['remitente', 'muelle', 'diminuta', 'brillante', 'antiguos', 'mano', 'puerta']);
      const rect = await page.wordRect(word, 0, { scroll: true });
      await pause(page, 200);
      const fresh = await page.wordRect(word, 0);
      await page.longPress(fresh.x, fresh.y);
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-placeholder') !== null || window.__e2e.popup()?.textContent.includes('Looking up'), { message: 'the lookup waiting' });
      await pause(page, 600);
      await ctx.capture('popup-loading', { note: `"${word}" (rect ${Math.round(rect.y)})` });
      await closePopup(page);
    },
  },
  {
    // The word-by-word mode's keys (popup-keys.ts): P at the first word of a chapter says so before going back. (Past a
    // chapter's last word N closes the panel and shows the chapter's end instead, PR 697: no line to show there.)
    name: 'popup-keys',
    keys: ['popup-keys'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.nextChapterTop();
      const first = await firstWordOfChapter(page);
      await waitForLookup(page);
      await page.key('p');
      await page.waitFor(() => window.__e2e.popup()?.textContent.includes('Start of') || null, { message: 'the line about the start of the chapter' });
      await settle(page);
      await ctx.capture('popup-keys', { note: `"${first.text}", then P` });
      await closePopup(page);
    },
  },
  {
    name: 'desk',
    keys: ['desk', 'shelf'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await page.openDesk();
      await ctx.capture('desk');
      await page.key('Escape');
      const head = await page.evaluate(() => window.__e2e.rect(document.querySelector('.running-head-title')));
      await page.click(head.x, head.y);
      await page.waitFor(() => document.querySelector('#shelf:not([hidden]) .shelf-tile'), { message: 'the shelf open' });
      await ctx.capture('shelf');
      await page.key('Escape');
    },
  },
  {
    name: 'slip',
    keys: ['tip-slip', 'what-changed'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      // Tips as for a new reader, then the card as for a reader from before (both stored before a reload).
      // With a mouse a click marks a word unless the reader set clicks to open it (level-ring.ts, clickChangesLevel):
      // the tip comes only after words opened one by one, so on a laptop the scene clicks the way such a reader does.
      await page.evaluate((mouse) => {
        localStorage.removeItem('hilight-tips');
        localStorage.removeItem('hilight-first-hint');
        if (mouse) localStorage.setItem('hilight-tap-changes-level', 'off');
      }, ctx.size !== 'phone');
      await page.reload();
      await page.waitForBook();
      // A tip comes only after the long way (round A, MA8): three new words in a row opened by tapping each one.
      const unknown = await page.evaluate(() => {
        const h = window.__e2e;
        const seen = new Set();
        return h.words().filter((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && !seen.has(s.dataset.word) && seen.add(s.dataset.word)).slice(0, 6).map((s) => s.dataset.word);
      });
      for (const word of unknown) {
        if (await page.evaluate(() => document.querySelector('.slip-tip') !== null)) break;
        const rect = await page.evaluate((w) => {
          const span = window.__e2e.words().find((x) => x.dataset.word === w && window.__e2e.inView(x));
          return span ? window.__e2e.rect(span) : null;
        }, word);
        if (!rect) continue;
        await page.click(rect.x, rect.y);
        await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 3000, message: `"${word}" opened` }).catch(() => {});
        await pause(page, 300);
      }
      const tip = await page.waitFor(() => document.querySelector('.slip-tip'), { message: 'the tip' }).catch(() => null);
      if (tip) await ctx.capture('tip-slip', { note: await page.evaluate(() => document.querySelector('.slip-tip').textContent) });
      else ctx.skip('tip-slip', 'no tip came');
      await page.evaluate(() => {
        localStorage.setItem('hilight-tips', JSON.stringify({ off: true, done: [], endsShown: 0 }));
        localStorage.removeItem('hilight-told-quieter-screen');
        // Both rows, the bottom bar's too, as a reader from before saw them, so the fit check sees every picture.
        localStorage.removeItem('hilight-told-known-hidden');
      });
      await page.reload();
      await page.waitForBook();
      await page.waitFor(() => document.querySelector('.what-changed'), { message: 'the card' });
      await ctx.capture('what-changed');
      await page.clickButton('Close', { within: '.what-changed' });
    },
  },
  {
    name: 'contents',
    keys: ['contents'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await page.openPlace('Contents');
      await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'the contents panel' });
      const count = await page.evaluate(() => document.querySelectorAll('#toc-panel .toc-link').length);
      await ctx.capture('contents', { note: `${count} entries` });
      await page.key('Escape');
    },
  },
  {
    name: 'vocab',
    keys: ['vocab-list', 'vocab-menu', 'vocab-frequent', 'vocab-filter', 'vocab-detail'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await page.openPlace('Vocabulary');
      await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list, #vocab-panel.open .vb-empty'), { message: 'the vocabulary panel' });
      await pause(page, 300);
      await ctx.capture('vocab-list');
      await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
      await pause(page, 200);
      await ctx.capture('vocab-menu');
      await page.key('Escape');
      await page.clickButton('Most frequent', { within: '#vocab-panel .vt-orders' });
      await pause(page, 300);
      await ctx.capture('vocab-frequent');
      await page.clickButton('Recent', { within: '#vocab-panel .vt-orders' });
      await page.clickButton('Learning', { within: '#vocab-panel .vt-level-row', partial: true });
      await pause(page, 300);
      await ctx.capture('vocab-filter');
      // A Learning word, opened from its row (the filter still on).
      const row = await page.evaluate(() => {
        const button = document.querySelector('#vocab-panel .vb-row-btn');
        if (!button) return null;
        button.scrollIntoView({ block: 'center' });
        return { ...window.__e2e.rect(button), word: button.querySelector('.vb-row-word').textContent };
      });
      if (row) {
        await pause(page, 100);
        const fresh = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
        await page.click(fresh.x, fresh.y);
        await page.waitFor(() => document.querySelector('#vocab-panel .vt-word .vb-entry-meaning:not(:has(.vb-quiet))') ?? document.querySelector('#vocab-panel .vt-word'), { timeout: 30_000, message: 'the word' });
        await pause(page, 300);
        await ctx.capture('vocab-detail', { note: `"${row.word}", opened from its row` });
        // On a phone the word's page replaces the list; on a laptop it opens beside it.
        if (await page.evaluate(() => window.__e2e.button('Back to Vocabulary', '#vocab-panel') !== null)) await page.clickButton('Back to Vocabulary', { within: '#vocab-panel' });
      } else {
        ctx.skip('vocab-detail', 'the list has no words');
      }
      await page.key('Escape');
    },
  },
  {
    name: 'practice-moves',
    keys: ['practice-moves-end', 'practice-moves-end-2', 'practice-moves-setting'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      // Learning, Familiar and Known: Learning words start at Recognise, Familiar ones at Remember.
      await setLevels(page, [
        { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
        { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
        { id: 3, name: 'Familiar', color: 'teal', style: 'highlight' },
        { id: 2, name: 'Known', color: 'green', style: 'none' },
      ]);
      await ctx.chapterTop();
      const wanted = { casa: ['1', 'Learning'], hablaba: ['3', 'Familiar'], era: ['3', 'Familiar'] };
      for (const [word, [level, name]] of Object.entries(wanted)) {
        const rect = await page.wordRect(word, 0, { scroll: true });
        if (!rect || rect.level === level) continue;
        await page.click(rect.x, rect.y);
        await page.waitFor(() => window.__e2e.popup()?.querySelector('button'), { timeout: 3000, message: `"${word}" open` }).catch(() => {});
        await page.clickButton(name, { within: '.hl-popup', partial: true }).catch(() => {});
        await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { timeout: 3000, message: `"${word}" ${name}` }, word, level).catch(() => {});
        await page.key('Escape');
      }
      // Only these three are due: casa (Learning, at Remember), hablar (Familiar, at Remember), era (Familiar, at
      // Produce, passed on time twice before), in that order.
      await page.evaluate(() => {
        const now = Date.now();
        const others = [...new Set(window.__e2e.words().filter((s) => ['1', '3'].includes(s.dataset.level)).map((s) => s.dataset.word))];
        const later = now + 30 * 86_400_000;
        const es = Object.fromEntries(others.map((w) => [w, { box: 3, due: later }]));
        const hablar = { box: 1, due: now - 2000, step: 1, level: 3 };
        Object.assign(es, { casa: { box: 1, due: now - 3000, step: 1, level: 1 }, hablaba: hablar, hablar, era: { box: 2, due: now - 1000, step: 2, level: 3, passes: 2 } });
        return window.__e2e.givePractice({ es });
      });
      await page.openPlace('Practice');
      await page.waitFor(() => document.querySelector('.practice-start'), { message: 'the practice start screen' });
      await chooseDueOrNew(page);
      await page.evaluate(() => document.querySelector('.practice-start').click());
      // casa right, hablar missed (and right when it comes back), era right.
      const answers = [true, false, true, true];
      for (let i = 0; i < 6; i++) {
        const kind = await page.waitFor(
          () => {
            if (document.querySelector('.practice-end')) return 'end';
            if (document.querySelector('.practice-card .hl-placeholder')) return null;
            return document.querySelector('.practice-show') ? 'card' : null;
          },
          { timeout: 30_000, message: 'a card or the end' },
        );
        if (kind === 'end') break;
        await pause(page, 200);
        await page.key(' ');
        await page.waitFor(() => document.querySelector('.practice-answer'), { message: 'the answer shown' });
        await page.key(answers[i] === false ? '1' : '2');
        await page.waitFor(() => !document.querySelector('.practice-answer'), { message: 'the next card' });
      }
      await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });
      await pause(page, 1000);
      await ctx.capture('practice-moves-end');
      await page.evaluate(() => document.querySelector('.practice-end-rows li:last-child')?.scrollIntoView({ block: 'end' }));
      await pause(page, 300);
      await ctx.capture('practice-moves-end-2');
      // Escape at a session's end steps back to Practice's start (PR 1135), and a second Escape closes Practice.
      await page.key('Escape');
      await page.waitFor(() => document.querySelector('.practice-end') === null, { message: "back at Practice's start" });
      if (await page.evaluate(() => document.querySelector('.modal') !== null)) await page.key('Escape');
      await page.waitFor(() => document.querySelector('.modal') === null, { message: 'practice closed' });
      await openSettingsAt(page, 'practice');
      await page.evaluate(() => document.querySelector('.practice-choices')?.scrollIntoView({ block: 'start' }));
      await pause(page, 300);
      await ctx.capture('practice-moves-setting');
      await page.key('Escape');
      await setLevels(page, null);
    },
  },
  {
    name: 'settings',
    keys: ['settings'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await openMenuItem(page, 'Settings');
      await page.waitFor(() => document.querySelector('.modal .book-tabs'), { message: 'Settings open' });
      // Each tab, and each page one step in, from its top to its end.
      let part = 1;
      for (const at of ['reading', 'text', 'opening', 'marking', 'levels', 'practice', 'edits', 'data', 'move', 'restore', 'backup-options', 'storage', 'kept-files', 'privacy', 'changes', 'reset', 'delete-everything']) {
        await turnSettingsTo(page, at);
        await page.evaluate(() => document.querySelector('.modal .modal-body')?.scrollTo(0, 0));
        await pause(page, 200);
        part = await captureScrolled(page, ctx, 'settings', part);
      }
      await page.key('Escape');
    },
  },
  {
    name: 'help',
    keys: ['help'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await openMenuItem(page, 'Help');
      await page.waitFor(() => document.querySelector('.modal .modal-body h3'), { message: 'Help open' });
      let part = await captureScrolled(page, ctx, 'help');
      // Each tab of Help (SP2), then the reading screen one step in, numbered on.
      for (const tab of ['Your words', 'Keyboard']) {
        await page.clickButton(tab, { within: '.help-content' });
        part = await captureScrolled(page, ctx, 'help', part);
      }
      await page.clickButton('Reading', { within: '.help-content' });
      await page.clickButton('The reading screen', { within: '.help-content' });
      await captureScrolled(page, ctx, 'help', part);
      await page.key('Escape');
    },
  },
  {
    name: 'review',
    keys: ['review', 'review-marked'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      await page.evaluate(() => {
        const s = window.__e2e.scroller();
        s.scrollTop = (s.scrollHeight - s.clientHeight) * 0.2;
      });
      await page.startStepping();
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-moves'), { message: 'the word-by-word mode on' });
      // A few words on, so that the word in focus is inside the text rather than its first word.
      for (let i = 0; i < 4; i++) {
        await page.clickButton('Next', { within: '.hl-popup-moves', partial: true });
        await pause(page, 150);
      }
      await waitForLookup(page);
      await settle(page);
      await ctx.capture('review');
      if (family(ctx.size) === 'phone') await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
      else await page.key('2');
      await pause(page, 200);
      await ctx.capture('review-marked');
      await closePopup(page);
    },
  },
  {
    name: 'toasts',
    keys: ['toast-undo', 'toast-error', 'toast-notice'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      // A tip in the slip keeps other toasts waiting their turn (story Q10): tips off first.
      if (await page.evaluate(() => document.querySelector('.slip-tip') !== null)) {
        await page.clickButton('No more tips');
        await page.waitFor(() => document.querySelector('.slip-tip') === null, { message: 'tips off' });
      }
      // Mark known is the K key and the vocabulary panel's foot; there is no toolbar.
      await page.key('k');
      await page.waitFor(() => document.querySelector('.undo-toast .message-line-text'), { message: 'the undo toast' });
      await ctx.capture('toast-undo');
      // Many words: "See N" opens their list (R21 design A), whose "Undo all N" takes them back.
      await page.clickButton('See', { within: '.toast-area', partial: true });
      await page.waitFor(() => document.querySelector('.changed-list'), { message: 'the list of words changed' });
      await page.clickButton('Undo all', { within: '.changed-list', partial: true });
      await page.waitFor(() => !document.querySelector('.undo-toast:not(.action-toast), .changed-list'), { message: 'the undo toast gone' });

      // A file that is not a book has its own screen now (story O4); an error toast comes from a backup that is not one.
      await openCopies(page);
      await page.setInputFiles('.copies-place .backup-open-input', [ctx.notAnEpub]);
      // The error shows in place, under the button that chose the file, until it is closed (CS22, shared parts).
      await page.waitFor(() => document.querySelector('.copies-place')?.textContent.includes('not a HiLight backup') || null, { message: 'the error in Backups' });
      await ctx.capture('toast-error');
      await page.escapeOut({ message: 'Backups closed' });

      // The word-by-word mode back past the start of a chapter: the step into the previous one is said by a notice.
      // (Forward it no longer crosses: past the last word the chapter's end shows, PR 697.)
      await ctx.nextChapterTop();
      await firstWordOfChapter(page);
      await waitForLookup(page);
      await page.key('p');
      await page.key('p');
      const crossed = await page.waitFor(() => document.querySelector('.notice-toast') !== null, { timeout: 5000, message: 'the notice' }).catch(() => false);
      if (!crossed) {
        ctx.skip('toast-notice', 'the word-by-word mode did not go back into the previous chapter');
      } else {
        await page.waitFor(() => !window.__e2e.busy(), { message: 'the previous chapter shown' });
        const notice = await page.evaluate(() => document.querySelector('.notice-toast')?.textContent ?? null);
        if (notice === null) ctx.skip('toast-notice', 'the notice went away as soon as the previous chapter was shown');
        else await ctx.capture('toast-notice', { note: `"${notice}"` });
      }
      await closePopup(page);
    },
  },
  {
    name: 'reference',
    keys: ['reference-empty', 'reference-book'],
    sizes: ['desktop'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      // The reference pane has no place on the desk: R opens it.
      await page.key('r');
      await page.waitFor(() => document.querySelector('#ref-pane'), { message: 'the reference pane' });
      await ctx.capture('reference-empty');
      const reference = ctx.books.ar ?? ctx.books.es;
      await page.setInputFiles('#ref-pane input[type="file"]', [reference]);
      await page.waitFor(() => document.querySelector('#ref-pane .ref-viewer') && !document.querySelector('#ref-pane .ref-drop-zone'), { timeout: 15_000, message: 'the reference file shown' });
      await pause(page, 500);
      await ctx.capture('reference-book', { note: `the ${ctx.books.ar ? 'Arabic' : 'Spanish'} book as the reference` });
      await page.clickButton('Close reference', { within: '#ref-pane' });
    },
  },
  {
    name: 'keyboard',
    keys: ['focus-footline', 'focus-dialog'],
    sizes: ['desktop'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await page.evaluate(() => document.activeElement?.blur());
      let reached = false;
      for (let i = 0; i < 25 && !reached; i++) {
        await page.key('Tab', { shift: true });
        reached = await page.evaluate(() => document.activeElement?.id === 'btn-desk');
      }
      if (!reached) throw new Error('Shift+Tab did not reach the footline');
      await ctx.capture('focus-footline', { note: await page.evaluate(() => `focus on ${document.activeElement?.getAttribute('aria-label')}`) });
      await page.key('?');
      // Focus goes to the dialog's title, so a screen reader starts at the top (focus inside the dialog either way).
      await page.waitFor(() => document.querySelector('.modal')?.contains(document.activeElement) || null, { message: 'Help open with focus inside it' });
      await ctx.capture('focus-dialog');
      await page.key('Escape');
    },
  },
  {
    name: 'japanese',
    keys: ['word-data-question', 'ja-horizontal', 'ja-vertical', 'ja-vertical-popup'],
    async run(page, ctx) {
      await calm(page);
      await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.ja]);
      await page.waitFor(() => document.querySelector('.word-list-question'), { timeout: 20_000, message: 'the word list question' });
      await settle(page);
      await ctx.capture('word-data-question');
      // The word data comes from the app's own server.
      await page.clickButton('Download and start reading', { within: '.word-list-question' }).catch(() => page.clickButton('Start reading with it', { within: '.word-list-question' }));
      ctx.current = 'ja';
      await waitForOpenBook(page);
      const ready = await waitForAnalyser(page);
      const label = await goToProse(page, 300);
      ctx.chapter = label;
      const ruby = await page.evaluate(() => window.__e2e.content().querySelectorAll('ruby').length);
      await ctx.capture('ja-horizontal', { note: `${ruby > 0 ? `${ruby} furigana on the page` : 'this book has no furigana'}${ready ? '' : '; the word data was not ready, basic splitting'}` });
      await setVertical(page, true);
      await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'vertical-rl', { timeout: 10_000, message: 'vertical text' });
      await pause(page, 300);
      await ctx.capture('ja-vertical');
      const word = await page.evaluate(() => {
        const h = window.__e2e;
        const box = h.scroller().getBoundingClientRect();
        const near = h.words().filter((s) => h.inView(s) && s.textContent.length >= 2 && /\p{Script=Han}/u.test(s.textContent));
        near.sort((a, b) => Math.abs(h.rect(a).x - (box.left + box.width * 0.55)) - Math.abs(h.rect(b).x - (box.left + box.width * 0.55)));
        const s = near[0];
        return s ? { ...h.rect(s), text: s.textContent } : null;
      });
      if (!word) throw new Error('no Japanese word on screen to press');
      // On a phone a tap opens a word's panel (a new reader's settings since 7 Dec); with a mouse a click marks the
      // word, and a long press opens it.
      if (ctx.size === 'phone') await page.click(word.x, word.y);
      else await page.longPress(word.x, word.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the popup in vertical text' });
      await waitForLookup(page);
      await ctx.capture('ja-vertical-popup', { note: `"${word.text}"` });
      await closePopup(page);
      await setVertical(page, false);
    },
  },
  {
    name: 'chinese',
    keys: ['zh-downloading', 'zh-reading', 'zh-popup'],
    async run(page, ctx) {
      if (!ctx.books.zh) {
        for (const key of this.keys) ctx.skip(key, 'no Chinese book given (--book-zh); the test books have none');
        return;
      }
      await calm(page);
      await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.zh]);
      await page.waitFor(() => document.querySelector('.word-list-question'), { timeout: 20_000, message: 'the word list question' });
      // The book waits for its language pack under the loading page, whose last step names the download. The pack is
      // held back until the picture is taken: from the app's own server it would otherwise come too fast to see.
      const release = page.holdRequests('lindera_wasm_bg');
      await page.clickButton('Download and start reading', { within: '.word-list-question' }).catch(() => page.clickButton('Start reading with it', { within: '.word-list-question' }));
      ctx.current = 'zh';
      const step = await page
        .waitFor(() => [...document.querySelectorAll('.hl-opening-steps li.now')].map((li) => li.textContent).find((text) => /language pack/.test(text)) ?? null, { timeout: 20_000, message: 'the language pack step on the loading page' })
        .catch(() => null);
      // A wait this long also says what makes opening slow (cover.ts, LONG_WAIT_MS): the picture shows the page as a long wait does.
      if (step) await page.waitFor(() => document.querySelector('.hl-opening-note.shown'), { timeout: 10_000, message: 'the slow-opening line' }).catch(() => null);
      const shown = step && (await ctx.capture('zh-downloading', { note: step }));
      release();
      if (!shown) ctx.skip('zh-downloading', 'the loading page never showed the language pack step');
      const ready = await waitForAnalyser(page);
      if (!ready) throw new Error('the Chinese language pack did not finish loading');
      await waitForOpenBook(page);
      ctx.chapter = await goToProse(page, 400);
      await ctx.capture('zh-reading', { note: ctx.chapterNote() });
      // A word of two characters or more near the middle of the screen.
      const word = await page.evaluate(() => {
        const h = window.__e2e;
        const middle = h.scroller().getBoundingClientRect().top + h.scroller().clientHeight * 0.4;
        const near = h.words().filter((x) => h.inView(x) && x.textContent.length >= 2 && /\p{Script=Han}/u.test(x.textContent));
        near.sort((a, b) => Math.abs(h.rect(a).y - middle) - Math.abs(h.rect(b).y - middle));
        return near[0]?.textContent ?? null;
      });
      if (!word) throw new Error('no Chinese word of two characters on screen');
      await openPopup(page, word);
      const shows = await page.evaluate(() => {
        const p = window.__e2e.popup();
        return { pinyin: p.querySelector('.hl-popup-phonetic') !== null, local: p.querySelector('.hl-popup-source') !== null };
      });
      await ctx.capture('zh-popup', { note: `"${word}"${shows.pinyin ? '' : '; no pinyin shown'}${shows.local ? '' : '; no local dictionary line shown'}` });
      await closePopup(page);
    },
  },
  {
    name: 'arabic',
    keys: ['ar-reading', 'ar-contents', 'ar-vocab'],
    async run(page, ctx) {
      await ctx.ensureBook('ar');
      await ctx.chapterTop();
      await ctx.capture('ar-reading', { note: ctx.chapterNote() });
      await page.openPlace('Contents');
      await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'the contents panel' });
      await ctx.capture('ar-contents');
      await page.key('Escape');
      await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'the contents panel closed' });
      await page.openPlace('Vocabulary');
      await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list'), { timeout: 30_000, message: 'the Arabic word list' });
      await pause(page, 300);
      await ctx.capture('ar-vocab');
      await page.key('Escape');
    },
  },
  {
    name: 'levels',
    keys: ['levels-settings', 'levels-settings-four', 'levels-reading', 'levels-popup', 'levels-review', 'levels-vocab', 'levels-six-reading', 'levels-six-review', 'levels-six-settings'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      await wordLevelsSection(page);
      await ctx.capture('levels-settings');
      await page.key('Escape');
      await setLevels(page, FOUR_LEVELS);
      await ctx.chapterTop();
      // Some learning words on to "Useful nouns" (one tap from Learning), as a reader would.
      const moved = await tapSome(page, '1', 3);
      await wordLevelsSection(page);
      await ctx.capture('levels-settings-four');
      await page.key('Escape');
      await ctx.chapterTop();
      await ctx.capture('levels-reading', { note: `${moved} words moved on to "Useful nouns"` });
      const word = await page.evaluate(() => window.__e2e.words().find((s) => window.__e2e.inView(s) && s.dataset.level === '3')?.textContent ?? null);
      if (word) {
        await openPopup(page, word);
        await ctx.capture('levels-popup', { note: `"${word}"` });
        await closePopup(page);
      } else ctx.skip('levels-popup', 'no word at the third level on screen');
      await reviewCapture(page, ctx, 'levels-review');
      await page.openPlace('Vocabulary');
      await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list, #vocab-panel.open .vb-empty'), { message: 'the vocabulary panel' });
      await pause(page, 300);
      await ctx.capture('levels-vocab');
      await page.key('Escape');
      await setLevels(page, SIX_LEVELS);
      await ctx.chapterTop();
      const moved6 = (await tapSome(page, '0', 4, 3)) + (await tapSome(page, '0', 4, 4)) + (await tapSome(page, '0', 4, 2));
      await ctx.capture('levels-six-reading', { note: `${moved6} more words moved on` });
      await reviewCapture(page, ctx, 'levels-six-review');
      await wordLevelsSection(page);
      await ctx.capture('levels-six-settings');
      await page.key('Escape');
      await setLevels(page, null);
    },
  },
  {
    // Its own scene: with the taps on a phone, both books together take longer than a scene may.
    name: 'levels-ja',
    keys: ['levels-ja', 'levels-ja-vertical'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await setLevels(page, SIX_LEVELS);
      // Japanese with six levels: the line and tint stop short of each end of a word; then vertical text.
      await calm(page);
      // On a new tab the Japanese book first asks about its language pack (as in the japanese scene).
      await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.ja]);
      await page.waitFor(() => document.querySelector('.word-list-question'), { timeout: 20_000, message: 'the word list question' });
      await page.clickButton('Download and start reading', { within: '.word-list-question' }).catch(() => page.clickButton('Start reading with it', { within: '.word-list-question' }));
      await waitForOpenBook(page);
      await waitForAnalyser(page);
      await calm(page);
      ctx.current = 'ja';
      ctx.chapter = await goToProse(page, 300);
      await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
      const ja = (await tapSome(page, '0', 6, 1)) + (await tapSome(page, '0', 4, 2)) + (await tapSome(page, '0', 4, 3)) + (await tapSome(page, '0', 4, 4));
      await ctx.capture('levels-ja', { note: `${ja} taps` });
      await setVertical(page, true);
      await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'vertical-rl', { timeout: 10_000, message: 'vertical text' });
      await pause(page, 300);
      await ctx.capture('levels-ja-vertical');
      await setVertical(page, false);
      await setLevels(page, null);
    },
  },
  {
    name: 'practice',
    keys: ['practice-start', 'practice-front', 'practice-revealed', 'practice-remember', 'practice-remember-shown', 'practice-definitions', 'practice-reverse', 'practice-end'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      // The canned dictionary has entries for these (and their dictionary forms). Recognise offers only definitions of
      // the same word class, so the nouns casa and bolsillo are the wrong choices for cocina there.
      for (const word of ['casa', 'hablaba', 'era', 'bolsillo', 'cocina']) {
        // A tap moves the word one level on; as many as it takes to reach learning. A place in the middle of a paragraph, not under a bar.
        for (let i = 0; i < 6; i++) {
          const rect = await page.wordRect(word, i % 2 === 0 ? 1 : 0, { scroll: true }) ?? (await page.wordRect(word, 0, { scroll: true }));
          if (!rect || rect.level === '1') break;
          await page.click(rect.x, rect.y);
          // On a phone a tap opens the word's sheet: its Learning button sets the level.
          await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] !== l || window.__e2e.popup()?.querySelector('button'), { timeout: 3000, message: `"${word}" changed` }, word, rect.level).catch(() => {});
          if ((await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word)) === rect.level) {
            await page.clickButton('Learning', { within: '.hl-popup', partial: true }).catch(() => {});
            await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { timeout: 3000, message: `"${word}" learning` }, word).catch(() => {});
            await page.key('Escape');
          }
        }
      }
      // A wrong choice needs its definition kept on the device. On a phone the taps above opened the word's panel, which
      // looks it up; a click on a laptop only marks the word, so it is looked up here.
      await openPopup(page, 'bolsillo');
      await closePopup(page);
      // The other learning words the scenes saved have no canned definition: they are put off for a month, so the session has these three.
      await page.evaluate(() => {
        const others = [...new Set(window.__e2e.words().filter((s) => s.dataset.level === '1').map((s) => s.dataset.word))].filter((w) => !['casa', 'hablaba', 'era', 'cocina'].includes(w));
        const later = Date.now() + 30 * 86_400_000;
        return window.__e2e.givePractice({ es: Object.fromEntries(others.map((w) => [w, { box: 3, due: later }])) });
      });
      await ctx.chapterTop();
      // One word at each step: cocina at Recognise, casa at Remember, hablar at Produce (stored code 2). era, not due,
      // was missed twice lately, so the start offers "Words you often miss" (R21 D). A step counts only while the word
      // is at the level stored with it, so the records carry the level the words have now (design check, 17 Dec: every
      // card had become Remember, and Recognise and Produce were no longer pictured).
      await page.evaluate(() => {
        const due = Date.now() - 1000;
        const level = Number(window.__e2e.levelsOf('casa')[0]);
        const later = Date.now() + 30 * 86_400_000;
        const es = { cocina: { box: 0, due, step: 0, level }, casa: { box: 1, due, step: 1, level }, era: { box: 1, due: later, step: 1, level, answers: 'rmrmr' }, ser: { box: 1, due: later, step: 1, level, answers: 'rmrmr' }, hablar: { box: 2, due, step: 2, level }, hablaba: { box: 2, due, step: 2, level } };
        return window.__e2e.givePractice({ es });
      });
      await page.openPlace('Practice');
      await page.waitFor(() => document.querySelector('.practice-start'), { message: 'the practice start screen' });
      await pause(page, 200);
      await ctx.capture('practice-start');
      await chooseDueOrNew(page);
      await page.evaluate(() => document.querySelector('.practice-start').click());
      const seen = new Set();
      for (let i = 0; i < 8; i++) {
        const kind = await page.waitFor(
          () => {
            if (document.querySelector('.practice-end')) return 'end';
            if (document.querySelector('.practice-card .hl-placeholder')) return null;
            if (document.querySelector('.practice-choice')) return 'recognise';
            if (document.querySelector('.practice-card .practice-meaning')) return 'say';
            return document.querySelector('.practice-show') ? 'remember' : null;
          },
          { timeout: 30_000, message: 'a card or the end' },
        );
        if (kind === 'end') break;
        await pause(page, 200);
        if (kind === 'recognise') {
          if (!seen.has(kind)) await ctx.capture('practice-front');
          // A wrong one, for its cross and the line over the answers: the word is cocina.
          await page.key(await page.evaluate(() => String(1 + [...document.querySelectorAll('.practice-choice-text')].findIndex((c) => !c.textContent.startsWith('kitchen')))));
          await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the right meaning' });
          if (!seen.has(kind)) await ctx.capture('practice-revealed');
          await page.key('Enter');
        } else {
          if (!seen.has(kind)) await ctx.capture(kind === 'say' ? 'practice-reverse' : 'practice-remember');
          await page.key(' ');
          await page.waitFor(() => document.querySelector('.practice-answer'), { message: 'the answer shown' });
          if (kind === 'remember' && !seen.has(kind)) await ctx.capture('practice-remember-shown');
          if (kind === 'remember' && !seen.has(kind)) {
            // The card's Check or fix the definition button opens every definition in a sheet over it (PD2).
            await page.key('f');
            await page.waitFor(() => document.querySelector('.practice-definitions-sheet'), { message: 'the Definitions sheet' });
            await pause(page, 300);
            await ctx.capture('practice-definitions');
            await page.key('Escape');
            await page.waitFor(() => !document.querySelector('.practice-definitions-sheet'), { message: 'the Definitions sheet closed' });
          }
          await page.key('2');
        }
        seen.add(kind);
        await page.waitFor(() => !document.querySelector('.practice-choice.right') && !document.querySelector('.practice-answer'), { message: 'the next card' });
      }
      await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });
      await pause(page, 1000);
      await ctx.capture('practice-end');
      // Escape at a session's end steps back to Practice's start (PR 1135), and a second Escape closes Practice.
      await page.key('Escape');
      await page.waitFor(() => document.querySelector('.practice-end') === null, { message: "back at Practice's start" });
      if (await page.evaluate(() => document.querySelector('.modal') !== null)) await page.key('Escape');
      await page.waitFor(() => document.querySelector('.modal') === null, { message: 'practice closed' });
      await page.key('Escape');
    },
  },
  {
    // Phrase selection, sprint A: three words selected by a finger sliding along the line (a mouse drag on a desktop),
    // their low panel (the phrase's only panel since 10 Dec).
    name: 'phrases',
    keys: ['phrase-sheet', 'phrase-marked'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      // Three neighbouring words on one line of a paragraph on screen, below its top bars.
      const run = await page.evaluate(() => {
        const h = window.__e2e;
        const words = h.words();
        for (let i = 0; i + 2 < words.length; i++) {
          const three = words.slice(i, i + 3);
          const rects = three.map((s) => s.getBoundingClientRect());
          if (!three.every((s) => h.inView(s)) || three[0].closest('p') === null || three[0].closest('h1, h2, h3')) continue;
          if (rects.some((r) => Math.abs(r.top - rects[0].top) > 2) || rects[0].top < 120) continue;
          return three.map((s) => h.rect(s));
        }
        return null;
      });
      if (!run) {
        for (const key of ['phrase-sheet', 'phrase-marked']) ctx.skip(key, 'no three words on one line on screen');
        return;
      }
      const [a, , c] = run;
      const points = Array.from({ length: 13 }, (_, i) => ({ x: a.x + ((c.x - a.x) * i) / 12, y: a.y }));
      if (page.mobile) {
        await page.touch('touchStart', [points[0]]);
        for (const p of points.slice(1)) {
          await pause(page, 16);
          await page.touch('touchMove', [p]);
        }
        await page.touch('touchEnd', []);
      } else {
        await page.mouse('mouseMoved', a.x, a.y);
        await page.mouse('mousePressed', a.x, a.y, { button: 'left', buttons: 1, clickCount: 1 });
        for (const p of points.slice(1)) {
          await pause(page, 16);
          await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 });
        }
        await page.mouse('mouseReleased', c.x, c.y, { button: 'left', buttons: 0, clickCount: 1 });
      }
      await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
      // The lines' lookups and the translation (or its link) settle.
      await page.waitFor(() => {
        const p = window.__e2e.popup();
        return p && !/Translating|Looking up/.test(p.textContent);
      }, { timeout: 30_000, message: 'the translation' });
      await pause(page, 300);
      const label = await page.evaluate(() => window.__e2e.popupLabel());
      await ctx.capture('phrase-sheet', { note: label });
      // Marked, closed and opened again from its first word: the marked phrase's own panel (26 Dec 2026).
      await page.clickButton('Learning', { within: '.hl-popup' });
      await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk'), { message: 'the phrase marked' });
      await closePopup(page);
      if (page.mobile) await page.click(a.x, a.y);
      else await page.longPress(a.x, a.y);
      await page.waitFor(() => {
        const panel = window.__e2e.popup()?.querySelector('.marked-phrase');
        return panel && !/Looking up/.test(panel.textContent);
      }, { timeout: 30_000, message: 'the marked phrase opened whole' });
      // A Learning phrase met again waits with its definition.
      if (await page.evaluate(() => Boolean(window.__e2e.button('Show definition', '.hl-popup')))) await page.clickButton('Show definition', { within: '.hl-popup' });
      await pause(page, 600);
      await ctx.capture('phrase-marked', { note: await page.evaluate(() => window.__e2e.popupLabel()) });
      // Forgotten again: the scenes that follow have the page as it was.
      await page.clickButton('Forget this phrase', { within: '.hl-popup' });
      await page.waitFor(() => !window.__e2e.root().querySelector('.hl-chunk'), { message: 'the phrase forgotten' });
      await closePopup(page);
    },
  },
  {
    name: 'narrow',
    keys: ['footline-320'],
    sizes: ['phone'],
    /** On its own tab, 320 × 640. */
    narrow: { width: 320, height: 640, mobile: true },
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      await page.evaluate(() => {
        const s = window.__e2e.scroller();
        s.scrollTop = (s.scrollHeight - s.clientHeight) * 0.3;
      });
      await ctx.capture('footline-320');
    },
  },
  {
    name: 'aa-sheet',
    keys: ['aa-sheet', 'aa-sheet-changed'],
    async run(page, ctx) {
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      await page.openPlace('Text');
      await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet open' });
      await ctx.capture('aa-sheet', { note: ctx.chapterNote() });
      const theme = await page.evaluate(() => localStorage.getItem('hilight-theme') ?? 'system');
      await page.clickButton('Larger text', { within: '#text-sheet' });
      await page.clickButton('Larger text', { within: '#text-sheet' });
      // A colour scheme is a drawn page with its name under it: the button or label that holds the name.
      const schemeRect = (n) => page.evaluate((name) => window.__e2e.rect([...document.querySelectorAll('#text-sheet button, #text-sheet label')].find((l) => l.textContent.trim().endsWith(name))), n);
      const sepia = await schemeRect('Sepia');
      await page.click(sepia.x, sepia.y);
      await pause(page, 300);
      await ctx.capture('aa-sheet-changed', { note: 'two steps larger, Sepia' });
      // Back as it was.
      await page.clickButton('Smaller text', { within: '#text-sheet' });
      await page.clickButton('Smaller text', { within: '#text-sheet' });
      const name = { system: 'Same as device', light: 'Light', sepia: 'Sepia', dark: 'Dark' }[theme] ?? 'Same as device';
      const back = await schemeRect(name);
      await page.click(back.x, back.y);
      await page.key('Escape');
      await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'the Text sheet closed' });
    },
  },
  {
    name: 'layers',
    keys: ['layers-reading', 'layers-menu', 'layers-text', 'layers-contents', 'layers-sort', 'layers-vocab', 'layers-vocab-word', 'layers-settings', 'layers-settings-inner', 'layers-practice', 'layers-word'],
    sizes: ['desktop'],
    async run(page, ctx) {
      const shot = async (key, fn) => {
        try {
          await fn();
          await pause(page, 350);
          await ctx.capture(key);
        } catch (error) {
          ctx.skip(key, String(error.message).split('\n')[0]);
        }
        for (let i = 0; i < 3; i++) {
          await page.key('Escape');
          await pause(page, 120);
        }
        await page.evaluate(() => document.querySelector('#btn-desk[aria-label="Close"]')?.click());
        await pause(page, 200);
      };
      await ctx.ensureBook('es');
      await ctx.chapterTop();
      await shot('layers-reading', async () => {});
      await shot('layers-menu', () => page.openDesk());
      await shot('layers-text', async () => {
        await page.openPlace('Text');
        await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'Text' });
      });
      await shot('layers-contents', async () => {
        await page.openPlace('Contents');
        await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents' });
      });
      await shot('layers-sort', async () => {
        await openMenuItem(page, 'Sort words');
        await page.waitFor(() => document.querySelector('.modal.sort-column, .modal .sort-card, .modal'), { message: 'Sort' });
      });
      await shot('layers-vocab', async () => {
        await page.openPlace('Vocabulary');
        await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list, #vocab-panel.open .vb-empty'), { message: 'Vocabulary' });
      });
      await shot('layers-vocab-word', async () => {
        await page.openPlace('Vocabulary');
        await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'a row' });
        const r = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
        await page.click(r.x, r.y);
        await page.waitFor(() => document.querySelector('#vocab-panel .vt-word'), { timeout: 30_000, message: 'the word' });
      });
      await shot('layers-settings', async () => {
        await openMenuItem(page, 'Settings');
        await page.waitFor(() => document.querySelector('.modal .book-tabs, .modal .place-tabs'), { message: 'Settings' });
      });
      await shot('layers-settings-inner', async () => {
        await openMenuItem(page, 'Settings');
        await page.waitFor(() => document.querySelector('.modal .book-tabs, .modal .place-tabs'), { message: 'Settings' });
        await turnSettingsTo(page, 'text');
      });
      await shot('layers-practice', async () => {
        await openMenuItem(page, 'Practice');
        await page.waitFor(() => document.querySelector('.modal'), { message: 'Practice' });
      });
      await shot('layers-word', async () => {
        await ctx.chapterTop();
        await openPopup(page, 'casa');
        await waitForLookup(page);
        await page.waitFor(() => window.__e2e.popup(), { message: 'the word card' });
      });
    },
  },
  {
    name: 'start-links',
    keys: ['start-returning', 'start-links', 'start-vocab', 'start-practice', 'start-paste'],
    async run(page, ctx) {
      // A returning reader: a book open before (also when this scene runs alone, with --only).
      if (ctx.current === null) await ctx.ensureBook('es');
      // The start page is behind the shelf's "Home" tile now (no Close book on the desk).
      await page.moreBooks();
      ctx.current = null;
      await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-current'), { message: 'the start page with Continue reading' });
      await pause(page, 300);
      await ctx.capture('start-returning');
      await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .upload-links'), { message: 'the start screen with its links' });
      await page.evaluate(() => document.querySelector('.upload-links').scrollIntoView({ block: 'center' }));
      await ctx.capture('start-links');
      await page.clickButton('Paste a text', { reveal: true });
      await page.waitFor(() => document.querySelector('.paste-place[open]'), { message: 'Paste a text open' });
      await pause(page, 400);
      await ctx.capture('start-paste');
      await page.clickButton('Close', { within: '.paste-place' });
      await page.waitFor(() => document.querySelector('.paste-place') === null, { message: 'Paste a text closed' });
      // The start page lists Vocabulary and Practice as rows under the books (guidelines build, group 4).
      if (await page.evaluate(() => ![...document.querySelectorAll('#upload-area .start-row, #upload-area .upload-link')].some((b) => b.textContent.trim() === 'Vocabulary'))) {
        ctx.skip('start-vocab', 'the start page has no Vocabulary button');
        ctx.skip('start-practice', 'the start page has no Practice button');
        return;
      }
      // The rows are buttons whose label is their visible word (.start-row-label).
      const startRow = (label) =>
        page.evaluate((l) => {
          const row = [...document.querySelectorAll('#upload-area .start-row, #upload-area .upload-link')].find((b) => b.textContent.trim() === l);
          if (!row) return null;
          row.scrollIntoView({ block: 'center' });
          return window.__e2e.rect(row);
        }, label);
      const vocabRow = await startRow('Vocabulary');
      await pause(page, 200);
      await page.click(vocabRow.x, vocabRow.y);
      await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel open' });
      await pause(page, 400);
      await ctx.capture('start-vocab');
      await calm(page);
      if (await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null)) await page.clickButton('Close', { within: '#footline' }).catch(() => {});
      await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel closed' });
      await pause(page, 300);
      const practiceRow = await startRow('Practice');
      await pause(page, 200);
      await page.click(practiceRow.x, practiceRow.y);
      await page.waitFor(() => document.querySelector('.practice-content[open], dialog[open]'), { message: 'Practice open' });
      await pause(page, 400);
      await ctx.capture('start-practice');
      await calm(page);
    },
  },
  {
    /**
     * Sort words in the Spanish starter book, a real story shipped with the app: the first word card, for the project's
     * GitHub page (tools/readme-pictures.mjs). The library's other phone pictures of Sort are of test books, whose
     * sentences are made up (design check, 17 Dec).
     */
    name: 'starter-sort',
    keys: ['starter-sort'],
    sizes: ['phone'],
    async run(page, ctx) {
      await calm(page);
      await openBook(page, new URL('../public/starters/es.epub', import.meta.url).pathname);
      await page.settled({ atLeast: 800 });
      // The page is scrolled past the chapter's heading and the note that says where the book opened, so the story's
      // own lines show above Sort.
      await page.evaluate(() => {
        const s = window.__e2e.scroller();
        s.scrollTop = Math.min(s.scrollHeight - s.clientHeight, 0.35 * s.clientHeight);
      });
      await pause(page, 400);
      await openMenuItem(page, 'Sort words');
      await page.waitFor(() => document.querySelector('.modal .sort-card, .modal button'), { timeout: 15_000, message: 'Sort' });
      // Sort opens on its start, with the words to sort. In the next pages, the cards' sentences come from the story,
      // where the book's most common words first appear in its title; the main button ("Sort 20 words") starts them.
      if (!(await page.evaluate(() => document.querySelector('.sort-pass .sort-card:not(.under)')))) {
        await page.clickButton('In the next pages', { within: '.modal' }).catch(() => {});
        await pause(page, 300);
        await page.evaluate(() => [...document.querySelectorAll('.modal button')].find((b) => /^Sort \d+ words/.test(b.textContent.trim()))?.click());
      }
      await page.waitFor(() => document.querySelector('.sort-pass .sort-card:not(.under)'), { timeout: 15_000, message: 'the first card' });
      await page.settled({ atLeast: 600 });
      await ctx.capture('starter-sort');
    },
  },
  {
    /**
     * The well-used reader (fixtures/full-book.mjs, PR 407): a 17-chapter novel, 4,000 words in five levels, phrases,
     * notes, practice and two months of history, restored from a backup on a new tab as a reader moving device does.
     * The places whose look depends on how much a reader has: the start page, Contents, Vocabulary, Practice, Sort,
     * History, and the backup reminder.
     */
    name: 'well-used',
    keys: ['full-start', 'full-reading', 'contents-scrolled', 'full-contents', 'full-vocab', 'vocab-bottom', 'full-word-page', 'full-practice', 'full-sort', 'sort-card', 'full-history', 'earlier-page', 'earlier-page-shown', 'toast-backup'],
    async run(page, ctx) {
      const place = (name) => PLACES.find(([n]) => n === name)[1];
      const open = async (name) => {
        await closeAll(page);
        await page.openPlace(name);
        await page.waitFor((sel) => document.querySelector(sel), { timeout: 15_000, message: `${name} open` }, place(name));
        await page.settled({ atLeast: 600 });
      };
      const scrollDown = async (name, fraction) => {
        const scroller = await mainScroller(page, place(name));
        if (!scroller) return false;
        await scrollBy(page, scroller, Math.round((scroller.scrollHeight - scroller.clientHeight) * fraction));
        return true;
      };
      await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
      await page.setInputFiles('.start-back .backup-open-input', [ctx.books.fullProfile]);
      await page.clickButton('Add from this backup', { reveal: true, timeout: 15_000 });
      await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 30_000, message: 'the backup added' });
      await page.escapeOut({ message: 'Backups closed' });
      await page.settled({ atLeast: 600 });
      await ctx.capture('full-start');
      await page.clickButton('Continue reading', { timeout: 10_000 });
      await page.waitForBook({ timeout: 30_000 });
      await page.settled({ atLeast: 800 });
      await ctx.capture('full-reading');

      await open('Contents');
      await ctx.capture('full-contents');
      if (await scrollDown('Contents', 0.6)) await ctx.capture('contents-scrolled');
      else ctx.skip('contents-scrolled', 'Contents fits without scrolling');

      await open('Vocabulary');
      await ctx.capture('full-vocab');
      // The first word of Most frequent, met in most chapters. A click on a row's word changes its level: the right
      // side of the row opens its page (as full-reader-agree.e2e.mjs does).
      await page.clickButton('Most frequent', { within: '#vocab-panel' });
      await page.settled({ atLeast: 600 });
      // On a small phone (320 × 568) the first row starts under the level filter and Close: it is scrolled to the middle
      // of the list first, so that the press lands on it.
      const row = await page.evaluate(() => {
        const button = document.querySelector('#vocab-panel .vb-row .vb-row-btn');
        button?.scrollIntoView({ block: 'center' });
        const r = button?.getBoundingClientRect();
        return r ? { x: r.right - 12, y: r.top + r.height / 2 } : null;
      });
      if (row) {
        await page.settled({ atLeast: 300 });
        await page.click(row.x, row.y);
        await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry .vt-word-head'), { timeout: 15_000, message: "the word's page" });
        await page.settled({ atLeast: 600 });
        await ctx.capture('full-word-page');
      } else ctx.skip('full-word-page', 'no row on screen');
      // The list again, as it opens, scrolled halfway down.
      await open('Vocabulary');
      if (await scrollDown('Vocabulary', 0.5)) await ctx.capture('vocab-bottom');
      else ctx.skip('vocab-bottom', 'the list fits without scrolling');

      await open('Practice');
      await ctx.capture('full-practice');
      await open('Sort words');
      await ctx.capture('full-sort');
      // The first word's card (Ane, 10 Dec: in dark it did not stand out from the sheet).
      if (await page.clickButton('Sort 5 words').then(() => true, () => false)) {
        await page.waitFor(() => document.querySelector('.sort-pass .sort-card:not(.under)'), { message: 'the first card' });
        await page.settled({ atLeast: 500 });
        await ctx.capture('sort-card');
      } else ctx.skip('sort-card', 'no Sort 5 words');
      await open('Reading log');
      await ctx.capture('full-history');
      // One of the hardest pages, read again: with nothing marked, then with a word pressed and the first look-ups shown.
      await page.waitFor(() => document.querySelector('button.diary-earlier-row'), { message: 'an earlier page' });
      await page.evaluate(() => document.querySelector('button.diary-earlier-row').click());
      await page.waitFor(() => document.querySelector('.diary-again-text'), { message: 'the page' });
      await page.settled({ atLeast: 600 });
      await ctx.capture('earlier-page');
      await page.evaluate(() => document.querySelectorAll('.diary-again-word')[4].click());
      await page.evaluate(() => document.querySelector('.diary-again-buttons').scrollIntoView({ block: 'end' }));
      await page.clickButton('Show what I looked up', { within: '.diary' });
      await page.settled({ atLeast: 600 });
      await ctx.capture('earlier-page-shown');

      // The backup reminder (story KW14): many words changed, and a week since the first change with no backup. It
      // waits for the chapter's end (story MA6), so the page is scrolled there.
      await closeAll(page);
      await page.evaluate(() => localStorage.setItem('hilight-backup-reminder', JSON.stringify({ changed: 260, reminded: 0, since: Date.now() - 9 * 86_400_000 })));
      await page.reload({ timeout: 30_000 });
      await page.waitForBook({ timeout: 30_000 });
      await page.settled({ atLeast: 600 });
      // The book's text, its chapter ends included, is in a shadow root (window.__e2e.root()).
      await page.evaluate(() => {
        const el = window.__e2e.scroller();
        el.scrollTop = el.scrollHeight;
      });
      const reminder = await page.waitFor(() => window.__e2e.root().querySelector('.hl-request') !== null || null, { timeout: 8000, message: 'the backup reminder' }).catch(() => null);
      if (reminder) {
        await page.evaluate(() => window.__e2e.root().querySelector('.hl-request').scrollIntoView({ block: 'center' }));
        await page.settled({ atLeast: 500 });
        await ctx.capture('toast-backup');
      }
      else ctx.skip('toast-backup', 'no backup reminder came at the chapter end');
    },
  },
  ...STEPS_SCENES,
];

async function captureScrolled(page, ctx, key, firstPart = 1) {
  // Step through the dialog's scrolling body one screenful (less 48 px) at a time; returns the next part's number.
  let next = firstPart;
  for (let part = 0; part < 10; part++) {
    const state = await page.evaluate((i) => {
      const el = document.querySelector('.modal .modal-body');
      const content = document.querySelector('.modal .modal-content');
      const scroller = [el, content].find((e) => e && e.scrollHeight > e.clientHeight + 4) ?? el;
      if (i > 0) {
        const before = scroller.scrollTop;
        scroller.scrollTop = before + scroller.clientHeight - 48;
        if (scroller.scrollTop <= before + 1) return null;
      }
      const box = scroller.getBoundingClientRect();
      const headings = [...scroller.querySelectorAll('h3')].filter((h) => {
        const r = h.getBoundingClientRect();
        return r.top >= box.top - 2 && r.bottom <= box.bottom + 2;
      }).map((h) => h.textContent.trim());
      return { headings, end: scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2 };
    }, part);
    if (!state) break;
    await ctx.capture(key, { part: next++, note: state.headings.length ? `headings in view: ${state.headings.join(', ')}` : 'continued' });
    if (state.end) break;
  }
  return next;
}

/** Wait until the language's word data is in use; false when it failed or took too long. */
async function waitForAnalyser(page) {
  try {
    await page.waitFor(() => document.querySelector('#footline .footline-analyser') === null && !window.__e2e.busy(), { timeout: ANALYSER_TIMEOUT_MS, interval: 250, message: 'the word data ready' });
    await waitForOpenBook(page);
    return !(await page.evaluate(() => [...document.querySelectorAll('.notice-toast')].some((n) => /Could not (load|download) .* word data/.test(n.textContent))));
  } catch {
    return false;
  }
}

/** The open book read down its columns or across, in the Text sheet's Direction row (story V4; as layout.e2e.mjs does). */
async function setVertical(page, on) {
  await page.openDesk();
  await page.clickButton('Text', { within: '#desk' });
  await page.waitFor(() => document.querySelector('.text-sheet.open .direction-choice'), { message: 'the Direction row' });
  const value = on ? 'down' : 'across';
  await page.evaluate((v) => document.querySelector(`.direction-choice input[value="${v}"]`).click(), value);
  // A choice that is the book's own way is not stored, so the page itself is waited for.
  await page.waitFor((mode) => getComputedStyle(window.__e2e.scroller()).writingMode === mode, { message: `the book read ${value}` }, on ? 'vertical-rl' : 'horizontal-tb');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.text-sheet.open') && !window.__e2e.busy(), { message: 'the Text sheet closed' });
  await pause(page, 300);
}



// ─── Word levels ───────────────────────────────────────────────────────

/** Four levels: all three styles and a custom colour (see the levels scene). */
const FOUR_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** The most levels there can be. */
const SIX_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 4, name: 'Almost there', color: 'blue', style: 'highlight' },
  { id: 5, name: 'Tricky', color: 'red', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** Store a level configuration (null: the default) and reload; the app reopens the book where it was. */
async function setLevels(page, levels) {
  await calm(page);
  await page.evaluate((v) => (v === null ? localStorage.removeItem('hilight-levels') : localStorage.setItem('hilight-levels', v)), levels && JSON.stringify(levels));
  await page.reload({ timeout: 30_000 });
  await waitForOpenBook(page);
}

/** Tap up to `n` words on screen at level `from`, `times` taps each; returns how many were tapped. */
async function tapSome(page, from, n, times = 1) {
  const targets = await page.evaluate((level, count) => {
    const h = window.__e2e;
    const seen = new Set();
    return h.words()
      .filter((s) => h.inView(s) && s.dataset.level === level && s.dataset.name === undefined && s.dataset.grammar === undefined && s.textContent.length >= 2)
      .filter((s) => !seen.has(s.dataset.word) && seen.add(s.dataset.word))
      .filter((_, i) => i % 2 === 1)
      .slice(0, count)
      .map((s) => s.dataset.word);
  }, from, n);
  // A tap opens the word's panel: the level `times` cells along its level row is pressed, as a reader moving it on.
  for (const word of targets) {
    const target = await page.evaluate((w) => {
      const h = window.__e2e;
      const s = h.words().find((x) => x.dataset.word === w && h.inView(x));
      return s ? h.rect(s) : null;
    }, word);
    if (!target) continue;
    await page.click(target.x, target.y);
    const opened = await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed]') != null, { timeout: 3000, message: `"${word}" opened` }).then(() => true, () => false);
    if (!opened) continue;
    await page.evaluate((steps) => {
      const cells = [...window.__e2e.popup().querySelectorAll('.level-band button[aria-pressed]')];
      const now = cells.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
      cells[Math.min(cells.length - 1, now + steps)]?.click();
    }, times);
    await page.waitFor((w, l) => window.__e2e.words().find((x) => x.dataset.word === w)?.dataset.level !== l, { timeout: 3000, message: `"${word}" changed` }, word, from).catch(() => {});
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { timeout: 3000, message: 'the panel closed' }).catch(() => {});
  }
  return targets.length;
}

/** Settings open at the Word levels section. */
async function wordLevelsSection(page) {
  await openMenuItem(page, 'Settings');
  await page.waitFor(() => document.querySelector('.modal .book-tabs'), { message: 'Settings open' });
  await turnSettingsTo(page, 'try', 'marks');
  await page.evaluate(() => document.querySelector('.modal .level-cards').scrollIntoView({ block: 'start' }));
  await pause(page, 200);
}

/** The word-by-word mode a few words in, captured. */
async function reviewCapture(page, ctx, key) {
  await ctx.chapterTop();
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-moves'), { message: 'the word-by-word mode on' });
  for (let i = 0; i < 3; i++) {
    await page.clickButton('Next', { within: '.hl-popup-moves', partial: true });
    await pause(page, 150);
  }
  await settle(page);
  await ctx.capture(key);
  await closePopup(page);
}

/** Long press the last word of the shown chapter that the word-by-word mode stops at, and wait for its definition. */
async function firstWordOfChapter(page) {
  return wordOfChapter(page, 0);
}

async function lastWordOfChapter(page) {
  return wordOfChapter(page, -1);
}

/** Open the chapter's first word (at 0), or its last that is not a name, a grammar word or Known (at -1). */
async function wordOfChapter(page, at) {
  const last = await page.evaluate(async (at) => {
    const words = window.__e2e.words();
    // The very first word (P from it has no earlier word to go to); the last one that a step can land on.
    const span = at === 0 ? words[0] : words.filter((s) => s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.level !== '2').at(at);
    await window.__e2e.reach(span);
    span.scrollIntoView({ block: 'center' });
    return { text: span.textContent, nth: window.__e2e.words(span.textContent).indexOf(span) };
  }, at);
  await pause(page, 300);
  const rect = await page.wordRect(last.text, last.nth);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the popup for "${last.text}"` });
  return last;
}

// ─── The run ───────────────────────────────────────────────────────────

const pad = (n) => String(n + 1).padStart(2, '0');

/**
 * Whether --only asks for the scene: by the scene's name ("popups"), by one of
 * the states it captures ("zh-popup"), or by a state's file name or number
 * ("30-zh-popup", "30", "5"), as index.md lists them. Only the scene's name
 * used to count, so a state's key or number skipped the scene that makes it.
 */
function sceneWanted(scene, only) {
  if (!only) return true;
  return only.some((wanted) =>
    wanted === scene.name ||
    scene.keys.some((key) => {
      const file = fileName(key).replace('.png', '');
      return wanted === key || wanted === file || (/^\d+$/.test(wanted) && file.startsWith(`${pad(Number(wanted) - 1)}-`));
    }),
  );
}

const fileName = catalogFileName;

function writeIndex(options, results, timing, liveRequests) {
  const bookLine = (lang, name) => `- ${name}: ${options.books[lang] ? `\`${basename(options.books[lang])}\`` : 'the generated test book'}`;
  const lines = [
    '# Screens',
    '',
    `Made ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by \`npm run screens\` in ${timing}.`,
    '',
    'Books:',
    bookLine('es', 'Spanish'),
    bookLine('ja', 'Japanese'),
    bookLine('zh', 'Chinese'),
    bookLine('ar', 'Arabic'),
    '',
    options.live
      ? `Dictionary: live answers from en.wiktionary.org (${liveRequests} requests).`
      : 'Dictionary: canned answers (e2e/fixtures/wiktionary.json): only "casa", "hablaba", "hablar", "mostraba", "mostraban", "mostrar", "bolsillo" and "cocina" have entries.',
    options.fonts ? 'Fonts: Google Fonts loaded from the network.' : 'Fonts: none loaded (--no-fonts): the fallback typefaces.',
    `Colour scheme: ${options.theme ?? 'System (light in headless Chrome)'}.`,
    '',
  ];
  for (const size of Object.keys(SIZES)) {
    const files = results.filter((r) => r.size === size && r.file).sort((a, b) => a.file.localeCompare(b.file));
    if (files.length === 0) continue;
    lines.push(`## ${SIZES[size].label}`, '');
    for (const r of files) {
      const what = CATALOG[CATALOG_INDEX.get(r.key)][3];
      const partNote = r.part ? ` Part ${r.part}${r.note ? ` (${r.note})` : ''}.` : r.note ? ` (${r.note})` : '';
      lines.push(`- \`${size}/${r.file}\`: ${what}${partNote}`);
    }
    lines.push('');
  }
  const skipped = results.filter((r) => r.skipped);
  lines.push('## Skipped', '');
  if (skipped.length === 0) lines.push('Nothing.');
  for (const r of skipped) lines.push(`- \`${fileName(r.key).replace('.png', '')}\` at ${r.size} size: ${r.skipped}`);
  const sizeOnly = CATALOG.filter(([, , sizes]) => sizes.length === 1);
  lines.push('', 'Captured at one size only, by design: ' + sizeOnly.map(([key, , sizes]) => `\`${fileName(key).replace('.png', '')}\` (${sizes[0]})`).join(', ') + '.', '');
  writeFileSync(join(options.out, 'index.md'), lines.join('\n'));
  // The same, for tools/screen-library.mjs: which state each file shows, and which states were skipped and why.
  writeFileSync(join(options.out, 'results.json'), JSON.stringify({ theme: options.theme ?? 'light', results }, null, 1));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const chromePath = findChrome();
  if (!chromePath) {
    console.log('No Chrome found. Install Google Chrome or Chromium, or set CHROME_PATH to its executable.');
    return 77;
  }
  const started = Date.now();
  const cleanups = [];
  const cleanup = async () => {
    for (const step of cleanups.reverse()) await step().catch(() => {});
    cleanups.length = 0;
  };
  process.on('SIGINT', () => cleanup().finally(() => process.exit(130)));

  try {
    if (!options.reuse || !existsSync(join(BUILD, 'index.html'))) build();
    const server = await startPreview(await freePort());
    cleanups.push(async () => server.stop());
    process.on('exit', () => server.kill());

    const work = mkdtempSync(join(tmpdir(), 'hilight-screens-'));
    cleanups.push(async () => rmSync(work, { recursive: true, force: true }));
    const fixtureBooks = { ...writeBooks(join(work, 'books')), ...writeFullBook(join(work, 'books')) };
    const books = {
      es: options.books.es ?? fixtureBooks.spanish,
      ja: options.books.ja ?? fixtureBooks.japanese,
      ar: options.books.ar ?? fixtureBooks.arabic,
      zh: options.books.zh ?? fixtureBooks.chinese,
      fullProfile: fixtureBooks.fullProfile,
    };
    const notAnEpub = join(work, 'notes.docx');
    writeFileSync(notAnEpub, 'Not a book.\n');
    const fixtures = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));

    const chrome = await launchChrome(chromePath);
    cleanups.push(() => chrome.stop());
    const connection = await Connection.open(chrome.url);
    cleanups.push(async () => connection.close());
    console.log(`Serving ${server.url}; writing to ${options.out}\n`);

    rmSync(options.out, { recursive: true, force: true });
    const results = [];
    const fitFound = [];
    const fontsFound = [];
    const reachFound = [];
    const spacingFound = [];
    let liveRequests = 0;
    const minWords = { es: options.books.es ? 800 : 150, ar: options.books.ar ? 800 : 150, ja: 300 };

    const newPage = async (size) => {
      const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
      const page = new Page(connection, {
        targetId, sessionId, mobile: size.mobile, width: size.width, height: size.height, origin: server.origin, fixtures,
        live: { fonts: options.fonts, wiktionary: options.live },
      });
      await page.init();
      await page.clearStorage();
      // A new reader is never told what changed since an earlier version (the app tells only readers with a reading place
      // stored). On the tab's first page that is stored up front, as the app itself does for a new reader: a reading place
      // the tab before still writes after the clear would bring the card over the menu button. A scene that removes it
      // and reloads still gets the card.
      await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `try { if (sessionStorage.getItem('e2e-first-page') === null) { sessionStorage.setItem('e2e-first-page', '1'); for (const k of ['hilight-told-quieter-screen', 'hilight-told-known-hidden']) if (localStorage.getItem(k) === null) localStorage.setItem(k, '1'); } } catch (e) {}`,
      });
      // The pages before reading (the setup page and the title page, story SP5) have their own tests: the scenes show the book.
      // The test on Learning words is turned on, so that the Recall scenes can show it (it is off unless chosen).
      await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `try { if (localStorage.getItem('hilight-sort-first-shown') === null) localStorage.setItem('hilight-sort-first-shown', '["en","es","fr","de","it","pt","ko","ja","zh","ar","ru","hi","th","vi","tr","pl","nl","sv","nb","da","fi"]'); if (localStorage.getItem('hilight-title-page') === null) localStorage.setItem('hilight-title-page', 'off'); if (localStorage.getItem('hilight-test-learning-words') === null) localStorage.setItem('hilight-test-learning-words', 'on'); } catch (e) {}`,
      });
      // Every document of the tab starts with the scheme chosen, before the app's own script reads it.
      if (options.textSize) {
        const source = `try { localStorage.setItem('hilight-text-size', ${JSON.stringify(String(options.textSize))}); } catch (e) {}`;
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source });
      }
      if (options.textZoom) {
        const source = `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html { font-size: ${options.textZoom}% !important; }'; document.head.append(s); });`;
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source });
      }
      if (options.theme) {
        const source = `try { localStorage.setItem('hilight-theme', ${JSON.stringify(options.theme)}); } catch (e) {}`;
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source });
      }
      // As the Home Screen app on an iPhone: iOS blurs the top 24 px, which the app keeps clear (base.css --top-blur).
      if ((options.topBlur && size.mobile) || size.homeScreen) {
        const source = `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = ':root { --top-blur: 24px !important; }'; document.head.append(s); });`;
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source });
      }
      // A look being tried out, laid over the app's own style sheets.
      if (options.css) {
        const source = `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.id = 'tried-look'; s.textContent = ${JSON.stringify(options.css)}; document.head.append(s); });`;
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source });
      }
      // The whole list replaces the one Page.init set, so reduced motion is named again.
      if (options.contrast || options.forcedColors) {
        const features = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
        if (options.contrast) features.push({ name: 'prefers-contrast', value: options.contrast });
        if (options.forcedColors) features.push({ name: 'forced-colors', value: 'active' });
        await page.session.send('Emulation.setEmulatedMedia', { features });
      }
      return page;
    };

    for (const size of Object.keys(SIZES)) {
      if (options.sizes ? !options.sizes.includes(size) : SIZES[size].extra) continue;
      const dir = join(options.out, size);
      mkdirSync(dir, { recursive: true });
      const sizeStarted = Date.now();
      const recordSkip = (key, reason) => {
        results.push({ size, key, skipped: reason });
        console.log(`  ${size}: skipped ${key}: ${reason}`);
      };
      const skipUnaccounted = (keys, reason) => {
        for (const key of statesUnaccountedFor(keys, family(size), results.filter((r) => r.size === size))) recordSkip(key, reason);
      };

      for (const scene of SCENES) {
        const sizes = scene.sizes ?? BOTH;
        if (!sizes.includes(family(size))) continue;
        if (SIZES[size].extra && scene.narrow) continue;
        if (!sceneWanted(scene, options.only)) continue;
        const dims = scene.narrow ?? SIZES[size];
        // Every scene starts on a new tab with a new reader (storage cleared), so a scene taken alone with --only
        // shows the same screen as in a run of every scene, and nothing one scene leaves open trips the next.
        const page = await newPage(dims);
        if (dims.homeScreen) await page.session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, right: 0, bottom: 34, left: 0 } });
        await page.goto(server.url);
        page.state ??= { current: null, chapter: null, mixed: {} };
        const state = page.state;
        const ctx = {
          appUrl: server.url,
          size,
          width: dims.width,
          books,
          notAnEpub,
          get current() {
            return state.current;
          },
          set current(lang) {
            state.current = lang;
          },
          get chapter() {
            return state.chapter;
          },
          set chapter(label) {
            state.chapter = label;
          },
          /**
           * Settle and capture. `quick` skips the waits, for a state that lasts a moment; `still`, a check run in the
           * page after the capture, drops the file when it fails (the state ended during the capture). Returns
           * whether the file was kept.
           */
          async capture(key, { part = 0, note = '', clip = null, quick = false, still = null } = {}) {
            // A toast left from an earlier state (a notice stays 8 s) would show where it does not belong.
            if (!quick && !key.startsWith('toast-')) {
              await page.waitFor(() => document.querySelector('.toast-area > *') === null, { timeout: 10_000, interval: 200, message: 'earlier toasts gone' }).catch(() => {});
            }
            if (!quick) await settle(page);
            const file = fileName(key, part);
            await page.screenshot(join(dir, file), { clip });
            if (options.fit) for (const problem of await fitProblems(page).catch(() => [])) fitFound.push({ size, file, ...problem });
            if (options.faces) fontsFound.push({ size, file, entries: await fontsUsed(page).catch((error) => [{ error: String(error) }]) });
            if (options.reach) reachFound.push({ size, file, ...(await controlsOnPage(page).catch(() => ({ controls: [] }))) });
            if (options.spacing) spacingFound.push({ size, file, buttons: await lastButtonSpaces(page) });
            if (options.styles) writeFileSync(join(dir, file.replace(/\.png$/, '.styles.json')), JSON.stringify(await page.evaluate(computedStyles)));
            if (still && !(await page.evaluate(still))) {
              rmSync(join(dir, file), { force: true });
              return false;
            }
            results.push({ size, key, part, file, note });
            console.log(`  ${size}/${file}${note ? `  (${note})` : ''}`);
            return true;
          },
          skip(key, reason) {
            // A state the catalog takes at the other size only is not missing here.
            if (!CATALOG[CATALOG_INDEX.get(key)][2].includes(family(size))) return;
            recordSkip(key, reason);
          },
          chapterNote: () => (state.chapter ? `chapter "${state.chapter}"` : ''),
          /** Open the language's book (if another is shown) at the chapter of running prose, with statuses mixed once. */
          async ensureBook(lang) {
            if (state.current !== lang) {
              await calm(page);
              await openBook(page, books[lang]);
              state.current = lang;
              state.chapter = await goToProse(page, minWords[lang] ?? 300);
            } else await calm(page);
            if (!state.mixed[lang]) {
              await ctx.chapterTop();
              const plan = await mixStatuses(page);
              console.log(`  ${size}: ${plan.known.length} words set known, ${plan.learning.length} learning (${plan.visible} unknown on screen before)`);
              state.mixed[lang] = true;
            }
          },
          /** At the top of the chapter after the chosen one. */
          async nextChapterTop() {
            await calm(page);
            const labels = await contentsLabels(page);
            const index = labels.indexOf(state.chapter);
            if (index < 0) throw new Error(`the chapter "${state.chapter}" is not in Contents`);
            await chooseEntry(page, Math.min(index + 1, labels.length - 1));
          },
          /** Back at the top of the chosen chapter. */
          async chapterTop() {
            // A place left open (Settings takes one Escape per page it is in) would take the menu's press.
            await calm(page);
            const labels = await contentsLabels(page);
            const index = labels.indexOf(state.chapter);
            if (index >= 0) await chooseEntry(page, index);
            else await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
          },
        };

        const sceneStarted = Date.now();
        try {
          await withTimeout(scene.run(page, ctx), scene.name === 'chinese' || scene.name === 'japanese' ? SCENE_TIMEOUT_MS + ANALYSER_TIMEOUT_MS : SCENE_TIMEOUT_MS, `scene ${scene.name}`);
        } catch (error) {
          const reason = String(error.message).split('\n')[0];
          console.log(`  ${size}: scene ${scene.name} failed: ${reason}`);
          if (process.env.SCREENS_DEBUG) console.log(error.stack);
          // What the page showed when the scene gave up, to see why without running it again.
          await page.screenshot(join(options.out, `failed-${size}-${scene.name}.png`)).catch(() => {});
          skipUnaccounted(scene.keys, `could not be reached: ${reason}`);
          // Start the next scene from a reloaded page, which reopens the last book.
          await page.reload({ timeout: 30_000 }).catch(() => {});
          await waitForOpenBook(page).catch(() => {});
          await calm(page).catch(() => {});
        }
        skipUnaccounted(scene.keys, `the scene "${scene.name}" ended without taking it`);
        console.log(`  ${size}: ${scene.name} ${((Date.now() - sceneStarted) / 1000).toFixed(1)} s`);
        // A request the page dropped while it waited for its turn (a popup closed) cannot be continued: not worth reporting.
        for (const e of page.errors.splice(0)) if (!e.includes('Invalid InterceptionId')) console.log(`    page error: ${e.slice(0, 200)}`);
        const wiktionary = page.liveRequests.filter((r) => r.includes('wiktionary.org'));
        liveRequests += wiktionary.length;
        if (process.env.SCREENS_DEBUG) for (const r of wiktionary) console.log(`    live: ${decodeURIComponent(r).slice(0, 160)}`);
        if (page.unexpectedRequests.length) console.log(`  blocked requests: ${page.unexpectedRequests.join(', ')}`);
        // Left before the tab closes, so that what the page stores as it goes (the reading place) is written now and not
        // into the next scene's cleared storage, where the card for readers from before would cover the menu button.
        await page.goto('about:blank').catch(() => {});
        await page.close();
      }
      // In a run of every scene, a state in the catalog that no scene lists is missing too.
      if (!options.only && !SIZES[size].extra) skipUnaccounted(CATALOG.map(([key]) => key), 'no scene takes it');
      console.log(`${size}: ${((Date.now() - sizeStarted) / 1000).toFixed(0)} s\n`);
    }

    const total = `${Math.round((Date.now() - started) / 1000)} s`;
    writeIndex(options, results, total, liveRequests);
    if (options.fit) writeFileSync(join(options.out, 'fit.json'), JSON.stringify(fitFound, null, 1));
    if (options.faces) writeFileSync(join(options.out, 'faces.json'), JSON.stringify(fontsFound, null, 1));
    if (options.reach) writeFileSync(join(options.out, 'reach.json'), JSON.stringify(reachFound, null, 1));
    if (options.spacing) writeFileSync(join(options.out, 'spacing.json'), JSON.stringify(spacingFound, null, 1));
    const count = results.filter((r) => r.file).length;
    const skipped = results.filter((r) => r.skipped).length;
    console.log(`${count} screenshots, ${skipped} states skipped, in ${total}${options.live ? `; ${liveRequests} Wiktionary requests` : ''}.`);
    console.log(`See ${join(options.out, 'index.md')}`);
    return 0;
  } finally {
    await cleanup();
  }
}

let code;
try {
  code = await main();
} catch (error) {
  console.error(`\nFailed: ${error.stack ?? error}`);
  code = 2;
}
process.exit(code);
