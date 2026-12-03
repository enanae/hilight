#!/usr/bin/env node
/**
 * An inventory of the definition popup (story D.1 of the design round): one
 * screenshot per state it can be in, at phone size (375 × 812, scale 2, touch)
 * and desktop size (1280 × 800, scale 1, mouse), in the light theme and, for
 * the busiest states, the dark one. The images and an index.html that lays
 * them out as a labelled grid go into one folder.
 *
 *   node e2e/popup-inventory.mjs [--out <dir>] [--reuse] [--only <scene,...>]
 *
 * --out     where to write (default e2e/.artifacts/popup-inventory)
 * --reuse   serve the last e2e build (e2e/.artifacts/build) without building
 * --only    only these scenes (see SCENES), for trying one out
 *
 * No request leaves the machine: Wiktionary is answered from e2e/fixtures/wiktionary.json
 * plus the entries added below, fonts with nothing, and the browser's translator is a stand-in
 * (or none), so the typefaces are the fallback ones. A state that cannot be reached is listed
 * with the reason in index.html.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Connection } from './lib/cdp.mjs';
import { findChrome, launchChrome } from './lib/chrome.mjs';
import { Page } from './lib/page.mjs';
import { writeBooks } from './fixtures/books.mjs';
import { zipStored } from './fixtures/zip.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(E2E, '..');
const BUILD = process.env.HILIGHT_BUILD_DIR || join(E2E, '.artifacts', 'build');
const BASE = '/hilight/';
const SCENE_TIMEOUT_MS = 240_000;

const SIZES = {
  phone: { width: 375, height: 812, mobile: true, label: 'Phone 375 px' },
  desktop: { width: 1280, height: 800, mobile: false, label: 'Desktop 1280 px' },
};

// ─── Arguments ─────────────────────────────────────────────────────────

function parseArgs(argv) {
  const options = { out: join(E2E, '.artifacts', 'popup-inventory'), reuse: false, only: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--out') options.out = resolve(value());
    else if (arg === '--reuse') options.reuse = true;
    else if (arg === '--only') options.only = value().split(',').map((s) => s.trim()).filter(Boolean);
    else throw new Error(`unknown argument ${arg}`);
  }
  return options;
}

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
  const child = spawn(process.execPath, [viteBin(), 'preview', '--outDir', BUILD, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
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

// ─── Books made for this inventory ─────────────────────────────────────

const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A one-chapter epub with the paragraphs given. */
function miniEpub({ id, title, lang, heading, paragraphs }) {
  const page = (body) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="UTF-8"/><title>${esc(title)}</title></head>
<body>
${body}
</body>
</html>`;
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:${id}</dc:identifier>
    <dc:title>${esc(title)}</dc:title>
    <dc:creator>Inventory</dc:creator>
    <dc:language>${lang}</dc:language>
    <meta property="dcterms:modified">2026-11-30T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="s0" href="c1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="s0"/></spine>
</package>`;
  return zipStored([
    ['mimetype', 'application/epub+zip'],
    [
      'META-INF/container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    ],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', page(`<nav epub:type="toc" id="toc"><h1>Contents</h1><ol><li><a href="c1.xhtml">${esc(heading)}</a></li></ol></nav>`)],
    ['OEBPS/c1.xhtml', page(`<h2>${esc(heading)}</h2>\n${paragraphs.map((p) => `<p>${p}</p>`).join('\n')}`)],
  ]);
}

const GERMAN = [
  'Der Sommerregen fiel leise auf die Dächer des kleinen Dorfes. Anna stand am Fenster und sah den Tropfen zu, die über das Glas liefen.',
  'Ihr Großvater saß am Tisch und las die Zeitung. Er sprach selten, aber wenn er etwas sagte, hörten alle zu.',
  'Am Abend kam der Wind zurück, und die Kinder liefen nach Hause. Die Straßen waren leer und das Licht in den Häusern war warm.',
  'Anna schrieb einen langen Brief an ihre Schwester. Sie erzählte vom Dorf, vom Garten und von dem Regen, der nicht aufhören wollte.',
];

const CHINESE = [
  '今天天气很好，我和朋友一起去公园散步。公园里有很多人，孩子们在草地上玩耍，老人们坐在树下聊天。',
  '我们走到湖边，看见水面上有几只白色的鸟。朋友说，春天的时候这里的花开得最漂亮。',
  '中午我们在小饭馆吃了面条。老板很热情，给我们送了一盘水果。回家的路上，天空慢慢变成了红色。',
  '晚上我写了一封信给姐姐，告诉她这里的生活很安静，也很舒服。我希望她有时间能来看看我。',
];

// ─── Dictionary entries added for the inventory ────────────────────────

const section = (lang, langName, partOfSpeech, definitions) => ({ [lang]: [{ partOfSpeech, language: langName, definitions: definitions.map((definition) => ({ definition, examples: [] })) }] });
const merge = (...parts) => {
  const out = {};
  for (const part of parts) for (const [lang, sections] of Object.entries(part)) out[lang] = [...(out[lang] ?? []), ...sections];
  return out;
};

const ADDED_ENTRIES = {
  // A long entry: two parts of speech with three long senses each, the most the popup shows (six).
  tiempo: merge(
    section('es', 'Spanish', 'Noun', [
      'time (the indefinite continued progress of existence and events in the past, present and future regarded as a whole, as measured by clocks and calendars)',
      'weather (the state of the atmosphere at a given place and time, with respect to temperature, wind, cloudiness and precipitation)',
      'tense (a grammatical category that places the action or state expressed by a verb in the past, present or future)',
    ]),
    section('es', 'Spanish', 'Noun', [
      'half (one of the two equal periods into which a football, basketball or hockey match is divided, and in which the players keep the ball in play)',
      'movement (one of the main sections of a symphony, sonata or other long musical work, each with its own tempo and character)',
      'stage (a distinct period in the development or course of a process, a project or a person\'s life, as marked off from those before and after it)',
    ]),
  ),
  Sommer: section('de', 'German', 'Noun', ['summer (the warmest season of the year, between spring and autumn)']),
  Regen: section('de', 'German', 'Noun', ['rain (water falling from the sky in drops)']),
};

/** What an answer for any word is in the languages whose book words the inventory does not know one by one. */
const AUTO = {
  ar: ['Arabic', 'Noun', 'boy, young male; child'],
  ja: ['Japanese', 'Noun', 'a thing, a person; stand-in meaning for the inventory'],
  zh: ['Chinese', 'Noun', 'day; sky; weather (stand-in meaning for the inventory)'],
};

function makeFixtures() {
  const fixtures = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));
  Object.assign(fixtures.definitions, ADDED_ENTRIES);
  const base = fixtures.definitions;
  fixtures.auto = null;
  fixtures.definitions = new Proxy(base, {
    get(target, key) {
      if (typeof key !== 'string' || key in target || !fixtures.auto) return target[key];
      const [name, partOfSpeech, meaning] = AUTO[fixtures.auto];
      return section(fixtures.auto, name, partOfSpeech, [meaning]);
    },
  });
  return fixtures;
}

// ─── Scripts run in the page before the app's own ──────────────────────

/** The dictionary's requests held or failed on command (as lookups.e2e.mjs does): window.__dict.mode is null, 'hold' or 'fail'. */
const DICTIONARY_SCRIPT = `(() => {
  const orig = window.fetch.bind(window);
  const s = (window.__dict = { mode: null });
  window.fetch = (input, init) => {
    const url = String(input && input.url ? input.url : input);
    if (!url.includes('wiktionary.org')) return orig(input, init);
    if (s.mode === 'fail') return Promise.reject(new TypeError('Failed to fetch'));
    if (s.mode === 'hold') {
      return new Promise((_, reject) => init && init.signal && init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))));
    }
    return orig(input, init);
  };
})();`;

/** The browser's translator: none ('none'), one that has the pair ('ready'), or one that is still downloading it ('progress'). */
const translatorScript = (mode) => `(() => {
  const mode = ${JSON.stringify(mode)};
  if (mode === 'none') { Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true }); return; }
  globalThis.Translator = {
    availability: async () => (mode === 'progress' ? 'downloadable' : 'available'),
    create: async (options) => {
      if (mode === 'progress') {
        const monitor = new EventTarget();
        if (options.monitor) options.monitor(monitor);
        await new Promise((r) => setTimeout(r, 150));
        const event = new Event('downloadprogress');
        event.loaded = 0.45;
        monitor.dispatchEvent(event);
        await new Promise(() => {});
      }
      return { translate: async () => 'Marta lived in a small house by the river.' };
    },
  };
})();`;

// ─── Page helpers ──────────────────────────────────────────────────────

const pause = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** Wait for fonts, images and finite animations, then two frames, so that a capture shows the settled screen. */
async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const deadline = Date.now() + 3000;
    for (;;) {
      const running = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
      if (running.length === 0 || Date.now() > deadline) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function waitForOpenBook(page, timeout = 30_000) {
  await page.waitFor(() => {
    const area = document.querySelector('#upload-area');
    return area?.classList.contains('hidden') && !window.__e2e.busy() && document.querySelector('#book-title')?.textContent;
  }, { timeout, message: 'the book open' });
  await pause(page, 300);
}

/** Open an epub; for a language with word data (Japanese, Chinese) answer the question yes and wait until the data is in use. */
async function openBook(page, path, { analyser = false } = {}) {
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
  if (analyser) {
    await page.waitFor(() => document.querySelector('.modal h2')?.textContent.includes('word data'), { timeout: 20_000, message: 'the word data question' });
    await page.clickButton('Download and use', { within: '.modal' }).catch(() => page.clickButton('Turn on', { within: '.modal' }));
    await waitForOpenBook(page);
    await page.waitFor(() => document.querySelector('.stat-analyser') === null && !window.__e2e.busy(), { timeout: 150_000, interval: 250, message: 'the word data ready' });
  }
  await waitForOpenBook(page);
}

/** Long-press the nth word with this text and wait for its popup. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  if (!rect) throw new Error(`"${text}" (${nth}) is not on the page`);
  await pause(page, 200);
  const fresh = await page.wordRect(text, nth);
  await page.longPress(fresh.x, fresh.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the popup for "${text}"` });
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
  await page.waitFor(() => window.__e2e.button('Close definition', '.hl-popup') ?? window.__e2e.button('Close phrase', '.hl-popup'), { message: 'a close button' });
  await page.evaluate(() => (window.__e2e.button('Close definition', '.hl-popup') ?? window.__e2e.button('Close phrase', '.hl-popup')).click());
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

const popupText = (page) => page.evaluate(() => window.__e2e.popup()?.textContent.replace(/\s+/g, ' ').trim() ?? null);

/** Chapter picked from the contents panel by position. */
async function chooseEntry(page, index) {
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'the contents panel with entries' });
  const rect = await page.evaluate((i) => {
    const link = document.querySelectorAll('#toc-panel .toc-link')[i];
    link.scrollIntoView({ block: 'center' });
    return window.__e2e.rect(link);
  }, index);
  await pause(page, 100);
  const fresh = await page.evaluate((i) => window.__e2e.rect(document.querySelectorAll('#toc-panel .toc-link')[i]), index);
  await page.click(fresh.x ?? rect.x, fresh.y ?? rect.y);
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { timeout: 15_000, message: 'the chosen section shown' });
  await pause(page, 300);
}

/** Long-press the last word of the section that the word-by-word mode stops at. */
async function defineLastWord(page) {
  const last = await page.evaluate(() => {
    const words = window.__e2e.words();
    const span = words.filter((s) => s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.level !== '2').at(-1);
    span.scrollIntoView({ block: 'center' });
    return { text: span.textContent, nth: window.__e2e.words(span.textContent).indexOf(span) };
  });
  await pause(page, 300);
  await define(page, last.text, last.nth);
  await waitForLookup(page);
  return last.text;
}

/** Three neighbouring words on one line of a paragraph on screen, selected as a phrase by sliding along the line. */
async function selectPhrase(page) {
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
  if (!run) throw new Error('no three words on one line on screen');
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
  await page.waitFor(() => {
    const p = window.__e2e.popup();
    return p && !p.querySelector('.phrase-word .hl-placeholder') && !/Translating/.test(p.textContent);
  }, { timeout: 30_000, message: 'the phrase lines looked up' });
  await pause(page, 300);
}

const FOUR_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];
const SIX_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 4, name: 'Almost there', color: 'blue', style: 'highlight' },
  { id: 5, name: 'Tricky', color: 'red', style: 'underline' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

// ─── Scenes ────────────────────────────────────────────────────────────

/**
 * Each scene opens a book on a fresh page (storage cleared) and captures one or
 * more states with t.cap(suffix, title, note). `dark`: also in the dark theme.
 * `settings`: localStorage entries set before the book opens. `book`: es, de, ar, ja, zh.
 * `translator` / `auto` / `offline`: see the scripts above and makeFixtures.
 * [group] names the section of the contact sheet.
 */
const SCENES = [
  // ── Definitions
  {
    id: 'short', group: 'The definition', dark: true,
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await t.cap('', 'A word with a short definition', '"casa": the header (word, ⋯, close), two short senses, the levels and Previous / Next.');
      await page.clickButton('More', { within: '.hl-popup' });
      await page.waitFor(() => document.querySelector('.hl-popup [role="menu"]'), { message: 'the menu' });
      await pause(page, 200);
      await t.cap('menu', 'The ⋯ menu open', 'Whole sentence, This is a name, Fix this word, All words (off); key chips only where a keyboard is used.');
    },
  },
  {
    id: 'long', group: 'The definition', dark: true,
    async run(page, t) {
      await define(page, 'tiempo');
      await waitForLookup(page);
      await t.cap('', 'A long definition with several senses', '"tiempo": a stand-in entry with two parts of speech and three long senses each (six, the most the popup shows).');
      if (page.mobile) {
        await page.evaluate(() => window.__e2e.button('Expand definition', '.hl-popup').click());
        await pause(page, 500);
        await t.cap('expanded', 'The same, the sheet at its large height', 'Phone only: the handle pulls the sheet up.');
      }
    },
  },
  {
    id: 'inflected', group: 'The definition',
    async run(page, t) {
      await define(page, 'hablaba');
      await waitForLookup(page);
      await t.cap('', 'An inflected form', '"hablaba": the form-of line, then the dictionary form\'s senses.');
    },
  },
  {
    id: 'sources', group: 'The definition', book: 'zh', auto: 'zh',
    async run(page, t) {
      const span = await page.evaluate(() => {
        const h = window.__e2e;
        const s = [...h.root().querySelectorAll('[data-gloss]')].find((x) => h.inView(x) && x.textContent.length >= 2 && x.dataset.cont === undefined);
        return s ? { ...h.rect(s), text: s.textContent } : null;
      });
      if (!span) throw new Error('no Chinese word with a gloss on screen');
      await page.longPress(span.x, span.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the Chinese popup' });
      await waitForLookup(page);
      await t.cap('', 'Several sources', `Chinese "${span.text}": the local dictionary's lines (named CC-CEDICT) above the Wiktionary entry (a stand-in answer).`);
    },
  },
  {
    id: 'compound', group: 'The definition', book: 'de',
    async run(page, t) {
      await define(page, 'Sommerregen');
      await waitForLookup(page);
      await t.cap('', 'A split compound word', 'German "Sommerregen" has no entry; the popup shows its two parts, Sommer and Regen (stand-in entries).');
    },
  },
  {
    id: 'none', group: 'No answer', dark: true,
    async run(page, t) {
      await define(page, 'Tomás');
      await waitForLookup(page);
      await t.cap('', 'No definition found', '"Tomás": "This is a name" as a plain link right under the message; the menu has the rest.');
    },
  },
  {
    id: 'name', group: 'No answer',
    async run(page, t) {
      await define(page, 'Tomás');
      await waitForLookup(page);
      await page.clickButton('This is a name', { within: '.hl-popup' });
      await page.waitFor(() => /is now marked as a name/.test(document.querySelector('.hl-popup .hl-popup-state')?.textContent ?? ''), { message: 'the undo in the state line' });
      await waitForLookup(page);
      await t.cap('undo', 'After "This is a name"', 'The mode moved on to the next word; the state line offers the undo ("Tomás is now marked as a name · Undo"), and no toast does.');
      await closePopup(page).catch(() => {});
      await define(page, 'Tomás');
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.waitFor(() => /is a name/.test(document.querySelector('.hl-popup [role="menu"]')?.textContent ?? ''), { message: 'the "is a name" row' });
      await t.cap('', 'A word marked as a name', '"Tomás" opened again: the menu row names the word ("Undo: Tomás is a name").');
    },
  },
  {
    id: 'connect', group: 'No answer', dark: true, offline: true,
    async run(page, t) {
      await page.evaluate(() => (window.__dict.mode = 'fail'));
      await define(page, 'casa', 1);
      await page.waitFor(() => /Could not connect/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'could not connect' });
      await pause(page, 600);
      await t.cap('', 'Could not connect', '"casa" with the network cut: the message and "Try again".');
    },
  },
  {
    id: 'loading', group: 'No answer',
    async run(page, t) {
      await page.evaluate(() => (window.__dict.mode = 'hold'));
      await define(page, 'casa', 1);
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-ph-line') !== null, { message: 'the placeholders' });
      await pause(page, 600);
      await t.cap('', 'Loading', 'The lookup is held: grey bars in the room of an entry, with the rest of the popup already there.');
    },
  },
  {
    id: 'slow', group: 'No answer',
    async run(page, t) {
      await page.evaluate(() => (window.__dict.mode = 'hold'));
      await define(page, 'casa', 1);
      await page.waitFor(() => document.querySelector('.hl-popup-slow'), { timeout: 8000, message: 'the slow line' });
      await pause(page, 300);
      await t.cap('', 'The dictionary is slow', 'After 5 s without an answer: "Keep waiting" and "Stop".');
      const timedOut = await page.waitFor(() => /taking too long/.test(window.__e2e.popup()?.textContent ?? ''), { timeout: 12_000, message: 'the timeout message' }).then(() => true, () => false);
      if (timedOut) {
        await pause(page, 300);
        await t.cap('timeout', 'The dictionary took too long', 'After 8 s: the message and "Try again".');
      } else t.skip('timeout', 'The dictionary took too long', 'the held request did not end in the timeout message within 12 s');
    },
  },
  // ── Fix this word
  {
    id: 'fix', group: 'Fix this word', dark: true,
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.clickButton('Fix this word', { within: '.hl-popup' });
      await page.waitFor(() => document.querySelector('.hl-popup .word-fix'), { message: 'the fix part open' });
      await pause(page, 500);
      await t.cap('', '"Fix this word" open', '"casa" between two words: in place of the body, with the way back; joins with the previous, next and next two words, Split, Dictionary form. On a phone at the large height.');
    },
  },
  {
    id: 'fix-undo', group: 'Fix this word',
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.clickButton('Fix this word', { within: '.hl-popup' });
      await page.clickButton('Join with next word', { within: '.hl-popup', partial: true });
      await pause(page, 700);
      await waitForLookup(page);
      await t.cap('state', 'After a join', 'The joined word, its undo in the state line ("... is now treated as one word · Undo"), no toast.');
      if (!(await page.evaluate(() => window.__e2e.popup() !== null))) {
        // The mode ended with the join: open the joined word again.
        const word = await page.evaluate(() => window.__e2e.words().find((s) => s.dataset.word?.includes(' '))?.textContent ?? null);
        if (!word) throw new Error('the joined word was not found after the join');
        await define(page, word);
      }
      await waitForLookup(page);
      const open = await page.evaluate(() => document.querySelector('.hl-popup .word-fix') !== null);
      if (!open) {
        await page.clickButton('More', { within: '.hl-popup' });
        await page.clickButton('Fix this word', { within: '.hl-popup' });
      }
      await page.waitFor(() => /Undo:/.test(document.querySelector('.hl-popup .word-fix')?.textContent ?? ''), { message: 'the Undo line of the correction' });
      await pause(page, 400);
      await t.cap('', '"Fix this word" open, with Undo offered', 'After "Join with next word": the same word, now joined, offers "Undo: ... is treated as one word" first.');
    },
  },
  {
    id: 'fix-split', group: 'Fix this word', book: 'de',
    async run(page, t) {
      await define(page, 'Sommerregen');
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.clickButton('Fix this word', { within: '.hl-popup' });
      await page.clickButton('Split between r and r', { within: '.hl-popup' });
      await page.clickButton('Split here', { within: '.hl-popup' });
      await pause(page, 700);
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.clickButton('Fix this word', { within: '.hl-popup' });
      await page.waitFor(() => /Undo:/.test(document.querySelector('.hl-popup .word-fix')?.textContent ?? ''), { message: 'the Undo line of the split' });
      await pause(page, 400);
      await t.cap('', 'A split word: one undo, no join back', 'German "Sommerregen" split into Sommer + regen, the first part opened: "Undo: ... is split into ..." and no "Join with next word" that would only do the same.');
    },
  },
  // ── Levels
  {
    id: 'levels-3', group: 'Levels',
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await t.cap('', 'Three levels (the default)', 'Unknown, Learning, Known.');
    },
  },
  {
    id: 'levels-4', group: 'Levels', settings: { 'hilight-levels': JSON.stringify(FOUR_LEVELS) },
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await t.cap('', 'Four levels', 'A level with its own colour and "text" style.');
    },
  },
  {
    id: 'levels-6', group: 'Levels', settings: { 'hilight-levels': JSON.stringify(SIX_LEVELS) },
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await t.cap('', 'Six levels (the most)', 'Two rows of three, every level whole.');
    },
  },
  // ── Word-by-word mode
  {
    id: 'mode-first', group: 'Stepping with the arrows',
    async run(page, t) {
      await define(page, 'Capítulo');
      await waitForLookup(page);
      await page.key('p');
      await page.waitFor(() => document.querySelector('.hl-popup .hl-popup-state'), { message: 'the line about the start of the chapter' });
      await settle(page);
      await t.cap('', 'Start of the chapter', 'P on the first word: "Start of this chapter. Press again ...".');
    },
  },
  {
    id: 'mode-last', group: 'Stepping with the arrows', dark: true,
    async run(page, t) {
      await defineLastWord(page);
      await page.key('n');
      await page.waitFor(() => document.querySelector('.hl-popup .hl-popup-state'), { message: 'the line about the end of the chapter' });
      await settle(page);
      await t.cap('', 'End of the chapter', 'N on the last word: the line says the chapter ends and that a second press goes on.');
    },
  },
  {
    id: 'mode-book-end', group: 'Stepping with the arrows',
    async run(page, t) {
      await chooseEntry(page, 2);
      await defineLastWord(page);
      await page.key('n');
      await page.waitFor(() => /End of this/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the chapter end line' });
      await page.key('n');
      await page.waitFor(() => /last word in this book/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the end of the book line' });
      await settle(page);
      await t.cap('', 'End of the book', 'N twice on the last word of the last chapter: "This is the last word in this book."');
    },
  },
  {
    id: 'all-words', group: 'Stepping with the arrows', settings: { 'hilight-word-mode-all-words': 'on' },
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await pause(page, 200);
      await t.cap('', '"Include known words" on', 'The setting "Include known words" is on: the menu row says On. (Off is the default, shown under "The ⋯ menu open".)');
    },
  },
  // ── Whole sentence
  {
    id: 'translate-ask', group: 'Translate sentence', translator: 'none', dark: true,
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.clickButton('Translate sentence', { within: '.hl-popup' });
      await page.waitFor(() => document.querySelector('.hl-popup .phrase-translation .question-main'), { message: 'the download question' });
      await pause(page, 400);
      await t.cap('', 'Whole sentence: the download question', 'From the menu: the sentence in the phrase sheet. No browser translator: the on-device engine asks before a one-time download (nothing is downloaded). The sheet at its default height.');
      await page.evaluate(() => window.__e2e.button('No thanks', '.hl-popup').click());
      await page.waitFor(() => document.querySelector('.hl-popup .phrase-translation a'), { message: 'the fallback link' });
      await pause(page, 500);
      await t.cap('link', 'Whole sentence: the fallback link', '"No thanks" gives the link to a translation site (on a phone with a share sheet, also "Open in a translation app on this phone"); the sheet is back at its usual height.');
    },
  },
  {
    id: 'translate-progress', group: 'Translate sentence', translator: 'progress',
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await page.key('s');
      await page.waitFor(() => /ready: 45%/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the progress line' });
      await pause(page, 300);
      await t.cap('', 'Whole sentence: progress', 'S (or the menu row): the browser is downloading the language pair (a stand-in at 45%).');
    },
  },
  {
    id: 'translate-result', group: 'Translate sentence', translator: 'ready',
    async run(page, t) {
      await define(page, 'ventana');
      await waitForLookup(page);
      await page.clickButton('More', { within: '.hl-popup' });
      await page.clickButton('Translate sentence', { within: '.hl-popup' });
      await page.waitFor(() => document.querySelector('.hl-popup .sentence-translation-text'), { message: 'the translation' });
      await pause(page, 500);
      await t.cap('', 'Whole sentence: a sentence of 15 words, translated', '"ventana": the whole sentence with its punctuation (more than the 12 words of a dragged phrase), the translation (a stand-in), the levels; the per-word lines stop at 8 with "7 more words".');
      await page.clickButton('Learning', { within: '.hl-popup-status', partial: true });
      await page.waitFor(() => /Phrase saved as/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the saved line' });
      await pause(page, 300);
      await t.cap('saved', 'Whole sentence: saved', 'The sentence saved as a phrase at Learning: the state line with Undo.');
    },
  },
  // ── Last looked up
  {
    id: 'last-seen-on', group: 'Last looked up',
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await closePopup(page);
      await define(page, 'casa', 2);
      await waitForLookup(page);
      await page.waitFor(() => document.querySelector('.hl-popup .hl-popup-last-seen'), { message: 'the last looked up part' });
      await t.cap('', '"Last looked up" shown (the default)', 'The word was opened before in another sentence: the sentence, book and day are shown.');
    },
  },
  {
    id: 'last-seen-off', group: 'Last looked up', settings: { 'hilight-last-seen': 'off' },
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await closePopup(page);
      await define(page, 'casa', 2);
      await waitForLookup(page);
      await pause(page, 300);
      await t.cap('', '"Last looked up" switched off', 'The setting "Show last lookup" off: the same second opening of "casa" without the part.');
    },
  },
  // ── Phrases
  {
    id: 'phrase', group: 'Phrases',
    async run(page, t) {
      await selectPhrase(page);
      await t.cap('', 'The phrase sheet', 'Three words selected: the phrase, its translation (the link, as no translator is there), the status buttons and one line per word.');
      await page.evaluate(() => window.__e2e.popup().querySelectorAll('.phrase-word')[1].click());
      await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of '), { message: "a word's definition from the sheet" });
      await waitForLookup(page);
      await t.cap('back', 'Opened from a phrase', 'The second word\'s definition with "Back to the phrase" above the word in the header.');
    },
  },
  {
    id: 'phrase-saved', group: 'Phrases', dark: true,
    async run(page, t) {
      await selectPhrase(page);
      await page.clickButton('Learning', { within: '.hl-popup-status', partial: true });
      await page.waitFor(() => /Phrase saved as/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the saved line' });
      await pause(page, 400);
      await t.cap('', 'The phrase sheet, saved', '"Learning" pressed: the state line "Phrase saved as Learning" with its Undo, and no toast.');
    },
  },
  // ── Other books
  {
    id: 'rtl', group: 'Other books', book: 'ar', auto: 'ar',
    async run(page, t) {
      const word = await page.evaluate(() => {
        const h = window.__e2e;
        const s = h.words().filter((x) => h.inView(x) && x.textContent.length >= 4)[3];
        return s ? { ...h.rect(s), text: s.textContent } : null;
      });
      if (!word) throw new Error('no Arabic word on screen');
      await page.longPress(word.x, word.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the Arabic popup' });
      await waitForLookup(page);
      await t.cap('', 'A right-to-left book', `Arabic "${word.text}" with a stand-in English entry.`);
    },
  },
  {
    id: 'vertical', group: 'Other books', book: 'ja', auto: 'ja', settings: { 'hilight-vertical': 'book' },
    async run(page, t) {
      await page.waitFor(() => getComputedStyle(window.__e2e.scroller()).writingMode === 'vertical-rl', { timeout: 10_000, message: 'vertical text' });
      await pause(page, 300);
      const word = await page.evaluate(() => {
        const h = window.__e2e;
        const box = h.scroller().getBoundingClientRect();
        const near = h.words().filter((s) => h.inView(s) && s.textContent.length >= 2 && /\p{Script=Han}/u.test(s.textContent));
        near.sort((a, b) => Math.abs(h.rect(a).x - (box.left + box.width * 0.55)) - Math.abs(h.rect(b).x - (box.left + box.width * 0.55)));
        const s = near[0];
        return s ? { ...h.rect(s), text: s.textContent } : null;
      });
      if (!word) throw new Error('no Japanese word on screen');
      await page.longPress(word.x, word.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the Japanese popup' });
      await waitForLookup(page);
      await t.cap('', 'A vertical Japanese book', `Japanese "${word.text}" with "Vertical text" on: the reading, the analyser's gloss and a stand-in entry.`);
    },
  },
  {
    id: 'horizontal-ja', group: 'Other books', book: 'ja', auto: 'ja',
    async run(page, t) {
      await pause(page, 300);
      const word = await page.evaluate(() => {
        const h = window.__e2e;
        const near = h.words().filter((s) => h.inView(s) && s.textContent.length >= 2 && /\p{Script=Han}/u.test(s.textContent));
        const s = near[2];
        return s ? { ...h.rect(s), text: s.textContent } : null;
      });
      if (!word) throw new Error('no Japanese word on screen');
      await page.longPress(word.x, word.y);
      await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the Japanese popup' });
      await waitForLookup(page);
      await t.cap('', 'The Japanese book with "Vertical text" off', `Japanese "${word.text}", the setting switched the other way (the book is then read across).`);
    },
  },
  // ── Settings
  {
    id: 'toolbar-bottom', group: 'Settings', sizes: ['phone'], settings: { 'hilight-toolbar-bottom': 'on' },
    async run(page, t) {
      await define(page, 'casa', 1);
      await waitForLookup(page);
      await t.cap('', '"Toolbar at the bottom" on', 'Phone: the sheet stands above the toolbar and the counts.');
    },
  },
];

// ─── The run ───────────────────────────────────────────────────────────

const slug = (text) => text.replace(/[^\w.-]+/g, '-');

function writeIndex(out, rows, skipped, notes) {
  const keys = [...rows.keys()];
  const groups = [];
  for (const key of keys) {
    const row = rows.get(key);
    let g = groups.find((x) => x.name === row.group);
    if (!g) groups.push((g = { name: row.group, rows: [] }));
    g.rows.push({ key, ...row });
  }
  const cell = (row, size, theme) => {
    const file = row.files[`${size}--${theme}`];
    if (!file) return '';
    const data = `data:image/png;base64,${readFileSync(join(out, file)).toString('base64')}`;
    return `<a href="${file}"><img loading="lazy" src="${data}" alt="${esc(row.title)}, ${size}, ${theme}" class="${size}"></a>`;
  };
  const sections = groups
    .map(
      (g) => `<section><h2>${esc(g.name)}</h2>
${g.rows
  .map((row) => {
    const hasDark = Object.keys(row.files).some((k) => k.endsWith('--dark'));
    return `<article>
<h3>${esc(row.title)} <span class="key">${esc(row.key)}</span></h3>
<p class="note">${esc(row.note)}</p>
<div class="pair"><figure><figcaption>Phone, light</figcaption>${cell(row, 'phone', 'light') || '<span class="none">not captured at this size</span>'}</figure>
<figure><figcaption>Desktop, light</figcaption>${cell(row, 'desktop', 'light') || '<span class="none">not captured at this size</span>'}</figure></div>
${hasDark ? `<div class="pair"><figure><figcaption>Phone, dark</figcaption>${cell(row, 'phone', 'dark')}</figure>
<figure><figcaption>Desktop, dark</figcaption>${cell(row, 'desktop', 'dark')}</figure></div>` : ''}
</article>`;
  })
  .join('\n')}
</section>`,
    )
    .join('\n');
  const skippedHtml = skipped.length
    ? `<section><h2>Not reached</h2><ul>${skipped.map((s) => `<li><strong>${esc(s.title)}</strong> (${esc(s.size)}, ${esc(s.theme)}): ${esc(s.reason)}</li>`).join('')}</ul></section>`
    : '';
  const images = [...rows.values()].reduce((n, r) => n + Object.keys(r.files).length, 0);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Definition popup inventory</title>
<style>
:root { color-scheme: light dark; --bg: #f6f5f2; --fg: #222; --muted: #666; --line: #d8d5cf; --card: #fff; }
@media (prefers-color-scheme: dark) { :root { --bg: #1b1b1d; --fg: #e8e8e8; --muted: #9a9a9a; --line: #3a3a3d; --card: #26262a; } }
body { margin: 0; padding: 16px; background: var(--bg); color: var(--fg); font: 15px/1.45 system-ui, sans-serif; }
h1 { font-size: 1.5rem; margin: 0 0 4px; }
h2 { font-size: 1.2rem; margin: 40px 0 8px; padding-bottom: 4px; border-bottom: 1px solid var(--line); }
h3 { font-size: 1rem; margin: 0 0 2px; }
.key { color: var(--muted); font-weight: normal; font-size: .8rem; margin-left: 6px; }
.lead, .note { color: var(--muted); margin: 2px 0 8px; max-width: 70ch; }
article { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 12px; margin: 14px 0; }
.pair { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; margin-top: 8px; }
figure { margin: 0; }
figcaption { font-size: .8rem; color: var(--muted); margin-bottom: 4px; }
img { display: block; border: 1px solid var(--line); border-radius: 4px; }
img.phone { width: 300px; height: auto; }
img.desktop { width: 640px; max-width: calc(100vw - 56px); height: auto; }
.none { color: var(--muted); font-size: .85rem; }
li { margin: 4px 0; }
</style></head><body>
<h1>The definition popup, state by state</h1>
<p class="lead">${rows.size} states, ${images} screenshots. Phone: 375 × 812 CSS px at scale 2. Desktop: 1280 × 800 at scale 1, cropped around the popup and its word. Light theme throughout; the dark theme for the busiest states. The images are embedded; a click opens the PNG file in the same folder. Dictionary answers, the translator and some entries are stand-ins; typefaces are the fallback ones (no network). Made ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by e2e/popup-inventory.mjs.</p>
${notes.length ? `<p class="lead">${notes.map(esc).join(' ')}</p>` : ''}
${sections}
${skippedHtml}
</body></html>`;
  writeFileSync(join(out, 'index.html'), html);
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

    const work = mkdtempSync(join(tmpdir(), 'hilight-popup-inventory-'));
    cleanups.push(async () => rmSync(work, { recursive: true, force: true }));
    const fixtureBooks = writeBooks(join(work, 'books'));
    const books = { es: fixtureBooks.spanish, ar: fixtureBooks.arabic, ja: fixtureBooks.japanese, de: join(work, 'books', 'german.epub'), zh: join(work, 'books', 'chinese.epub') };
    writeFileSync(books.de, miniEpub({ id: 'inv-de-0001', title: 'Der Regen', lang: 'de', heading: 'Der Sommerregen', paragraphs: GERMAN }));
    writeFileSync(books.zh, miniEpub({ id: 'inv-zh-0001', title: '安静的生活', lang: 'zh', heading: '公园里的一天', paragraphs: CHINESE }));
    const fixtures = makeFixtures();

    const chrome = await launchChrome(chromePath);
    cleanups.push(() => chrome.stop());
    const connection = await Connection.open(chrome.url);
    cleanups.push(async () => connection.close());
    console.log(`Serving ${server.url}; writing to ${options.out}\n`);

    rmSync(options.out, { recursive: true, force: true });
    mkdirSync(options.out, { recursive: true });
    /** key -> { group, title, note, files: { 'phone--light': file } } */
    const rows = new Map();
    const skipped = [];
    const notes = [];
    const unexpected = new Set();

    for (const scene of SCENES) {
      if (options.only && !options.only.includes(scene.id)) continue;
      for (const sizeName of Object.keys(SIZES)) {
        if (scene.sizes && !scene.sizes.includes(sizeName)) continue;
        for (const theme of scene.dark ? ['light', 'dark'] : ['light']) {
          const size = SIZES[sizeName];
          const label = `${scene.id} ${sizeName} ${theme}`;
          const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
          const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
          const page = new Page(connection, { targetId, sessionId, mobile: size.mobile, width: size.width, height: size.height, origin: server.origin, fixtures });
          const done = new Set();
          const t = {
            async cap(suffix, title, note) {
              const key = suffix ? `${scene.id}-${suffix}` : scene.id;
              await settle(page);
              const file = `${slug(key)}--${sizeName}--${theme}.png`;
              let clip = null;
              if (!size.mobile) {
                clip = await page.evaluate(() => {
                  const p = window.__e2e.popup();
                  if (!p) return null;
                  const boxes = [p.getBoundingClientRect()];
                  const pressed = window.__e2e.root()?.querySelector('.hl-pressed');
                  if (pressed) boxes.push(pressed.getBoundingClientRect());
                  const pad = 36;
                  let left = Math.min(...boxes.map((b) => b.left)) - pad;
                  let top = Math.min(...boxes.map((b) => b.top)) - pad;
                  let right = Math.max(...boxes.map((b) => b.right)) + pad;
                  let bottom = Math.max(...boxes.map((b) => b.bottom)) + pad;
                  const w = Math.max(640, right - left);
                  const h = Math.max(420, bottom - top);
                  left = Math.max(0, Math.min(left, innerWidth - w));
                  top = Math.max(0, Math.min(top, innerHeight - h));
                  return { x: left, y: top, width: Math.min(w, innerWidth), height: Math.min(h, innerHeight) };
                });
              }
              await page.screenshot(join(options.out, file), { clip });
              const row = rows.get(key) ?? { group: scene.group, title, note, files: {} };
              row.files[`${sizeName}--${theme}`] = file;
              rows.set(key, row);
              done.add(key);
              console.log(`  ${file}`);
            },
            skip(suffix, title, reason) {
              skipped.push({ title, size: sizeName, theme, reason });
              done.add(suffix ? `${scene.id}-${suffix}` : scene.id);
              console.log(`  skipped ${title}: ${reason}`);
            },
          };
          try {
            await page.init();
            await page.clearStorage();
            await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: DICTIONARY_SCRIPT });
            if (scene.translator) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: translatorScript(scene.translator) });
            else await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: translatorScript('none') });
            fixtures.auto = scene.auto ?? null;
            await page.goto(server.url);
            await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)') && window.__e2e.button('Open an epub'), { message: 'the upload screen' });
            const settings = { 'hilight-theme': theme, ...(scene.settings ?? {}) };
            await page.evaluate((entries) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, settings);
            await page.reload({ timeout: 30_000 });
            await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)') && window.__e2e.button('Open an epub'), { message: 'the upload screen again' });
            const lang = scene.book ?? 'es';
            await openBook(page, books[lang], { analyser: lang === 'ja' || lang === 'zh' });
            if (scene.offline) await page.setOffline(true);
            console.log(`${label}`);
            await withTimeout(scene.run(page, t), SCENE_TIMEOUT_MS, `scene ${scene.id}`);
          } catch (error) {
            const reason = String(error.message).split('\n')[0];
            console.log(`  ${label} failed: ${reason}`);
            if (done.size === 0) skipped.push({ title: scene.id, size: sizeName, theme, reason });
            else skipped.push({ title: `${scene.id} (the rest of the scene)`, size: sizeName, theme, reason });
          }
          for (const e of page.errors.splice(0)) if (!e.includes('Invalid InterceptionId') && !e.includes('status of 404')) console.log(`    page error: ${e.slice(0, 200)}`);
          for (const r of page.unexpectedRequests) unexpected.add(r);
          await page.close();
          fixtures.auto = null;
        }
      }
    }

    if (unexpected.size) {
      notes.push(`Requests the pages made that nothing answered (failed, none left the machine): ${[...unexpected].slice(0, 6).join(', ')}.`);
      console.log(`blocked requests: ${[...unexpected].join(', ')}`);
    }
    writeIndex(options.out, rows, skipped, notes);
    const images = [...rows.values()].reduce((n, r) => n + Object.keys(r.files).length, 0);
    console.log(`\n${rows.size} states, ${images} screenshots, ${skipped.length} not reached, in ${Math.round((Date.now() - started) / 1000)} s.`);
    console.log(`See ${join(options.out, 'index.html')}`);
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
