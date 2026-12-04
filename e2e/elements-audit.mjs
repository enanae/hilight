#!/usr/bin/env node
/**
 * An element audit for a design review: the states `screens.mjs` does not capture (the Phrases list with entries,
 * Settings one page at a time, six word levels, a practice card) as pictures, and for every state the computed
 * style of each control, heading and piece of text, written to <out>/<theme>/<size>/audit.json:
 * size, type, radius, padding, border, colours, the contrast of text against what is behind it, and the height of
 * every control. `e2e/elements-summary.mjs` groups them.
 *
 *   HILIGHT_BUILD_DIR=dist-elements node e2e/elements-audit.mjs [--out <dir>] [--theme light|sepia|dark] [--sizes phone,desktop] [--reuse]
 *
 * It uses the test books and the canned dictionary (e2e/fixtures), as screens.mjs does. Nothing is sent to the network.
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
import { turnSettingsTo } from './lib/settings.mjs';
import { writeBooks } from './fixtures/books.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(E2E, '..');
const BUILD = process.env.HILIGHT_BUILD_DIR || join(E2E, '.artifacts', 'build');
const BASE = '/hilight/';
const SIZES = {
  phone: { width: 375, height: 812, mobile: true },
  desktop: { width: 1280, height: 800, mobile: false },
};

function parseArgs(argv) {
  const options = { out: join(E2E, '.artifacts', 'elements'), theme: 'light', sizes: ['phone', 'desktop'], reuse: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out') options.out = resolve(argv[++i]);
    else if (arg === '--theme') options.theme = argv[++i];
    else if (arg === '--sizes') options.sizes = argv[++i].split(',');
    else if (arg === '--reuse') options.reuse = true;
    else throw new Error(`unknown argument ${arg}`);
  }
  return options;
}

const viteBin = () => join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

function build() {
  const r = spawnSync(process.execPath, [viteBin(), 'build', '--outDir', BUILD, '--emptyOutDir', '--logLevel', 'warn'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`vite build failed:\n${r.stdout}\n${r.stderr}`);
}

const freePort = () =>
  new Promise((res, rej) => {
    const s = createServer();
    s.unref();
    s.on('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => res(port));
    });
  });

async function startPreview(port) {
  const url = `http://127.0.0.1:${port}${BASE}`;
  const child = spawn(process.execPath, [viteBin(), 'preview', '--outDir', BUILD, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
  const deadline = Date.now() + 20_000;
  while (!(await fetch(url).then((r) => r.ok, () => false))) {
    if (Date.now() > deadline) throw new Error('vite preview did not answer');
    await sleep(100);
  }
  return { url, origin: `http://127.0.0.1:${port}`, stop: () => child.kill('SIGTERM') };
}

const pause = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => setTimeout(r, 250));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

/** Runs in the page: one record per visible control, heading and piece of text. */
function auditInPage(state) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rgba = (css) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top, bottom) => {
    const a = top[3] + bottom[3] * (1 - top[3]);
    return a === 0 ? [0, 0, 0, 0] : [0, 1, 2].map((i) => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a).concat(a);
  };
  const lum = ([r, g, b]) => {
    const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const background = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    let base = rgba(getComputedStyle(document.documentElement).backgroundColor);
    if (base[3] === 0) base = [255, 255, 255, 1];
    return layers.reverse().reduce((under, layer) => over(layer, under), base);
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    if (r.right <= 0 || r.left >= innerWidth) return false;
    for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).display === 'none' || e.hasAttribute('inert')) return false;
    return !el.closest('.visually-hidden');
  };
  // Every rule that styles a pressed control, with :active taken out, so that an element can be asked whether it
  // has one (the press tint that shows a finger's touch was taken; story NA3).
  /** A selector list's parts, split at the commas outside brackets (an :is() list holds commas of its own). */
  const partsOf = (list) => {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i] === '(') depth++;
      else if (list[i] === ')') depth--;
      else if (list[i] === ',' && depth === 0) {
        parts.push(list.slice(start, i));
        start = i + 1;
      }
    }
    return parts.concat(list.slice(start));
  };
  const pressRules = [];
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules && !rule.selectorText) collect(rule.cssRules);
      else if (rule.selectorText?.includes(':active')) {
        for (const part of partsOf(rule.selectorText)) if (part.includes(':active')) pressRules.push(part.replaceAll(':active', '').trim() || '*');
      }
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      collect(sheet.cssRules);
    } catch {
      // A sheet from another origin cannot be read.
    }
  }
  const pressed = (el) => pressRules.some((sel) => {
    try {
      return el.matches(sel);
    } catch {
      return false;
    }
  });
  const root = document.querySelector('dialog[open]') ?? document;
  const controls = 'label.theme-thumb, label.spacing-option, label.level-style, label.level-swatch, button, a[href], select, input:not([type=radio]):not([type=checkbox]), input[type=radio], input[type=checkbox], textarea, summary, [role=button], [role=switch]';
  const out = [];
  const record = (el, kind) => {
    if (!visible(el)) return;
    if (!record.done) record.done = new Map();
    const list = record.done.get(kind) ?? new WeakSet();
    if (list.has(el)) return;
    list.add(el);
    record.done.set(kind, list);
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const text = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const fg = rgba(s.color);
    const bg = background(el);
    const effective = over(fg, bg);
    out.push({
      state,
      kind,
      tag: el.tagName.toLowerCase(),
      cls: [...el.classList].slice(0, 3).join('.'),
      type: el.getAttribute('type') || '',
      text,
      w: Math.round(r.width),
      h: Math.round(r.height),
      fs: s.fontSize,
      fw: s.fontWeight,
      ff: s.fontFamily.split(',')[0].replace(/["']/g, ''),
      tt: s.textTransform === 'none' ? '' : s.textTransform,
      ls: s.letterSpacing === 'normal' ? '' : s.letterSpacing,
      radius: s.borderTopLeftRadius,
      pad: `${s.paddingTop} ${s.paddingRight} ${s.paddingBottom} ${s.paddingLeft}`,
      border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
      bg: s.backgroundColor,
      color: s.color,
      contrast: Math.round(ratio(effective, bg) * 100) / 100,
      outline: s.outlineStyle === 'none' ? '' : `${s.outlineWidth} ${s.outlineStyle}`,
      press: kind === 'control' ? (pressed(el) ? 'tint' : s.webkitTapHighlightColor === 'rgba(0, 0, 0, 0)' ? 'none' : 'flash') : '',
      select: kind === 'control' ? s.webkitUserSelect || s.userSelect : '',
      callout: kind === 'control' ? s.webkitTouchCallout ?? '' : '',
    });
  };
  for (const el of root.querySelectorAll(controls)) record(el, 'control');
  for (const el of root.querySelectorAll('h1, h2, h3, h4, [role=heading]')) record(el, 'heading');
  for (const el of root.querySelectorAll('p, span, div, li, label, dt, dd, td, th, kbd, output, small, strong, em')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (own && !el.closest('.hl-popup, .reader-content, #book-content')) record(el, 'text');
  }
  return out;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const chromePath = findChrome();
  if (!chromePath) {
    console.log('No Chrome found.');
    return 77;
  }
  if (!options.reuse || !existsSync(join(BUILD, 'index.html'))) build();
  const server = await startPreview(await freePort());
  const work = mkdtempSync(join(tmpdir(), 'hilight-elements-'));
  const books = writeBooks(join(work, 'books'));
  const notAnEpub = join(work, 'notes.txt');
  writeFileSync(notAnEpub, 'Not a book.\n');
  const fixtures = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));
  const chrome = await launchChrome(chromePath);
  const connection = await Connection.open(chrome.url);
  try {
    for (const sizeName of options.sizes) {
      const size = SIZES[sizeName];
      const dir = join(options.out, options.theme, sizeName);
      rmSync(dir, { recursive: true, force: true });
      mkdirSync(dir, { recursive: true });
      const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
      const page = new Page(connection, { targetId, sessionId, mobile: size.mobile, width: size.width, height: size.height, origin: server.origin, fixtures, live: { fonts: true, wiktionary: false } });
      await page.init();
      await page.clearStorage();
      await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(options.theme)}); } catch (e) {}` });
      await page.goto(server.url);

      const records = [];
      let n = 0;
      const snap = async (name, { shot = true } = {}) => {
        await settle(page);
        records.push(...(await page.evaluate(auditInPage, name)));
        if (shot) {
          const file = `extra-${String(++n).padStart(2, '0')}-${name}.png`;
          await page.screenshot(join(dir, file));
          console.log(`  ${sizeName}/${file}`);
        }
      };
      const step = async (name, fn) => {
        try {
          await fn();
        } catch (error) {
          console.log(`  ${sizeName}: ${name} failed: ${String(error.message).split('\n')[0]}`);
          await page.screenshot(join(dir, `failed-${name}.png`)).catch(() => {});
          for (let i = 0; i < 4; i++) await page.key('Escape').catch(() => {});
        }
      };
      const closeAll = async () => {
        for (let i = 0; i < 4; i++) {
          const open = await page.evaluate(() => document.querySelector('.modal[open], #toc-panel.open, #vocab-panel.open, #desk, #text-sheet.open') !== null || window.__e2e.popup() !== null);
          if (!open) break;
          await page.key('Escape');
          await pause(page, 200);
        }
      };

      await step('upload', async () => {
        await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
        await snap('upload');
      });
      await step('error-toast', async () => {
        await page.setInputFiles('input[type="file"][accept*=".epub"]', [notAnEpub]);
        await page.waitFor(() => document.querySelector('.error-toast'), { message: 'an error toast' });
        await snap('error-toast');
        // An error stays until it is closed (CS22).
        await page.evaluate(() => document.querySelectorAll('.error-toast [aria-label="Dismiss"]').forEach((b) => b.click()));
        await page.waitFor(() => !document.querySelector('.error-toast'), { timeout: 15_000, message: 'the error gone' });
      });

      await page.setInputFiles('input[type="file"][accept*=".epub"]', [books.spanish]);
      await page.waitFor(() => document.querySelector('#upload-area')?.classList.contains('hidden') && !window.__e2e.busy() && document.querySelector('#book-title')?.textContent, { timeout: 30_000, message: 'the book' });
      await pause(page, 400);
      await step('reading', () => snap('reading'));
      await step('desk', async () => {
        await page.openDesk();
        await snap('desk');
        await closeAll();
      });
      await step('text-sheet', async () => {
        await page.openPlace('Text');
        await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'Text sheet' });
        await snap('text-sheet');
        await closeAll();
      });
      await step('contents', async () => {
        await page.openPlace('Contents');
        await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'contents' });
        await pause(page, 300);
        await snap('contents');
        await closeAll();
      });

      // Two saved phrases, so that the Phrases list has entries: three words on one line, a status chosen in the sheet.
      const savePhrase = async (skip) => {
        const run = await page.evaluate((skipLines) => {
          const h = window.__e2e;
          const words = h.words();
          let found = 0;
          for (let i = 0; i + 2 < words.length; i++) {
            const three = words.slice(i, i + 3);
            const rects = three.map((s) => s.getBoundingClientRect());
            if (!three.every((s) => h.inView(s)) || three[0].closest('h1, h2, h3') || rects.some((r) => Math.abs(r.top - rects[0].top) > 2) || rects[0].top < 120) continue;
            if (found++ < skipLines) continue;
            return three.map((s) => h.rect(s));
          }
          return null;
        }, skip);
        if (!run) throw new Error('no three words on a line');
        const [a, , c] = run;
        const points = Array.from({ length: 13 }, (_, i) => ({ x: a.x + ((c.x - a.x) * i) / 12, y: a.y }));
        if (size.mobile) {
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
        await page.waitFor(() => !/Translating/.test(window.__e2e.popup()?.textContent ?? ''), { timeout: 30_000, message: 'translation settled' }).catch(() => {});
      };
      await step('phrases-save', async () => {
        for (const [skip, status] of [[0, 'Learning'], [1, 'Known']]) {
          await savePhrase(skip);
          const rect = await page.evaluate((name) => {
            const b = [...window.__e2e.popup().querySelectorAll('.status-choice button')].find((x) => x.textContent.trim().startsWith(name));
            return b ? window.__e2e.rect(b) : null;
          }, status);
          if (rect) await page.click(rect.x, rect.y);
          await pause(page, 400);
          if (skip === 0) await snap('phrase-sheet-saved');
          await page.waitFor(() => document.querySelector('.toast-area > *') === null, { timeout: 12_000, interval: 200, message: 'toasts gone' }).catch(() => {});
          await closeAll();
        }
      });
      await step('vocab-words', async () => {
        await page.openPlace('Vocabulary');
        await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list, #vocab-panel.open .vb-empty'), { message: 'vocabulary' });
        await pause(page, 300);
        await snap('vocab-words');
      });
      await step('vocab-phrases', async () => {
        await page.choose('Show', 'phrases', { within: '#vocab-panel' });
        await pause(page, 300);
        await snap('vocab-phrases');
        await page.choose('Show', 'book', { within: '#vocab-panel' });
      });
      await step('vocab-peek', async () => {
        const row = await page.evaluate(() => {
          const b = document.querySelector('#vocab-panel .vb-row-btn');
          if (!b) return null;
          b.scrollIntoView({ block: 'center' });
          return window.__e2e.rect(b);
        });
        if (!row) throw new Error('no word row');
        await pause(page, 150);
        const fresh = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
        await page.click(fresh.x, fresh.y);
        await page.waitFor(() => document.querySelector('#vocab-panel .vb-peek'), { timeout: 30_000, message: 'peek' });
        await snap('vocab-peek');
      });
      await step('vocab-entry', async () => {
        await page.clickButton('Open entry', { within: '#vocab-panel' });
        await page.waitFor(() => document.querySelector('#vocab-panel .vb-entry'), { timeout: 30_000, message: 'entry' });
        await pause(page, 300);
        await snap('vocab-entry');
        await page.clickButton('Vocabulary', { within: '#vocab-panel', partial: true });
      });
      await step('vocab-menu', async () => {
        await page.clickButton('More', { within: '#vocab-panel' });
        await page.waitFor(() => document.querySelector('#vocab-menu.open'), { message: 'vocab menu' });
        await snap('vocab-menu');
        await page.key('Escape');
        await closeAll();
      });

      // Practice: two learning words, then the start screen, a card, the answer, the end.
      await step('practice', async () => {
        // A toast left from the phrases would cover the dialog's Start button on a phone (a finding of the review): dismissed here.
        await page.evaluate(() => document.querySelectorAll('.toast-area .toast-close').forEach((b) => b.click()));
        for (const word of ['casa', 'hablaba']) {
          for (let i = 0; i < 6; i++) {
            const rect = await page.wordRect(word, 0, { scroll: true });
            if (!rect || rect.level === '1') break;
            await page.click(rect.x, rect.y);
            await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] !== l, { message: `"${word}" changed` }, word, rect.level);
          }
        }
        // The canned dictionary has entries for these two only: the other learning words are put off for a month.
        await page.evaluate(() => {
          const others = [...new Set(window.__e2e.words().filter((s) => s.dataset.level === '1').map((s) => s.dataset.word))].filter((w) => w !== 'casa' && w !== 'hablaba');
          const later = Date.now() + 30 * 86_400_000;
          localStorage.setItem('hilight-practice', JSON.stringify({ es: Object.fromEntries(others.map((w) => [w, { box: 3, due: later }])) }));
        });
        await page.openPlace('Practice');
        await page.waitFor(() => document.querySelector('.practice-start'), { message: 'practice start' });
        await snap('practice-start');
        await page.evaluate(() => { document.querySelector('.practice-source:last-of-type')?.click(); }); await page.evaluate(() => document.querySelector('.practice-start').click());
        await page.waitFor(() => document.querySelector('.practice-card'), { message: 'a card' });
        await pause(page, 200);
        await snap('practice-card');
        await page.evaluate(() => (document.querySelector('.practice-choice') ?? document.querySelector('.practice-show'))?.click());
        await page.waitFor(() => document.querySelector('.practice-answer, .practice-choice.right'), { timeout: 30_000, message: 'the answer' });
        await pause(page, 200);
        await snap('practice-answer');
        for (let i = 0; i < 3 && !(await page.evaluate(() => document.querySelector('.practice-end') !== null)); i++) {
          await page.evaluate(() => document.querySelector('.practice-knew, .practice-next')?.click());
          await pause(page, 400);
          if (await page.evaluate(() => document.querySelector('.practice-show, .practice-choice:not(:disabled)') !== null)) {
            await page.evaluate(() => (document.querySelector('.practice-choice') ?? document.querySelector('.practice-show'))?.click());
            await pause(page, 400);
          }
        }
        await page.waitFor(() => document.querySelector('.practice-end'), { timeout: 10_000, message: 'practice end' });
        await snap('practice-end');
        await closeAll();
        await closeAll();
      });

      // Settings: the whole dialog audited, then each section brought to the top of the dialog and photographed.
      await step('settings', async () => {
        await page.openDesk();
        await page.clickButton('Settings', { within: '#desk' });
        await page.waitFor(() => document.querySelector('.modal .book-tabs'), { message: 'Settings' });
        // Six levels: the most.
        await turnSettingsTo(page, 'try', 'marks');
        for (let i = 0; i < 4; i++) {
          const added = await page.evaluate(() => {
            const b = document.querySelector('.modal .level-add');
            if (!b || b.disabled) return false;
            b.click();
            return true;
          });
          if (!added) break;
          await pause(page, 250);
        }
        // Each page of the book (and each tab of Try on your book), photographed from its top.
        for (const [at, tab] of [['contents'], ['try', 'page'], ['try', 'marks'], ['try', 'taps'], ['try', 'sound'], ['study'], ['fix'], ['data']]) {
          await turnSettingsTo(page, at, tab ?? null);
          await page.evaluate(() => document.querySelector('.modal-body')?.scrollTo(0, 0));
          await pause(page, 150);
          await snap(`settings-${tab ?? at}`);
        }
        await closeAll();
      });
      await step('help', async () => {
        await page.openDesk();
        await page.clickButton('Help', { within: '#desk' });
        await page.waitFor(() => document.querySelector('.modal .help-content, .help-content'), { message: 'Help' });
        await snap('help');
        await page.evaluate(() => document.querySelector('.modal-body')?.scrollTo(0, 99999));
        await pause(page, 150);
        await snap('help-end');
        await closeAll();
      });
      await step('undo-toast', async () => {
        await page.key('k');
        await page.waitFor(() => document.querySelector('.undo-toast'), { message: 'undo toast' });
        await snap('undo-toast');
        await page.waitFor(() => document.querySelector('.toast-area > *') === null, { timeout: 15_000, interval: 200, message: 'toast gone' }).catch(() => {});
      });
      if (!size.mobile) {
        await step('reference', async () => {
          // The reference pane has no place on the desk: R opens it.
          await page.key('r');
          await page.waitFor(() => document.querySelector('#ref-pane'), { message: 'reference pane' });
          await pause(page, 300);
          await snap('reference-empty');
          await page.clickButton('Close reference', { within: '#ref-pane' });
        });
      }
      writeFileSync(join(dir, 'audit.json'), JSON.stringify(records));
      console.log(`${sizeName}: ${records.length} records\n`);
      await page.close();
    }
  } finally {
    try { connection.close(); } catch {}
    await chrome.stop();
    server.stop();
    rmSync(work, { recursive: true, force: true });
  }
  return 0;
}

let code;
try {
  code = await main();
} catch (error) {
  console.error(`\nFailed: ${error.stack ?? error}`);
  code = 2;
}
process.exit(code);
