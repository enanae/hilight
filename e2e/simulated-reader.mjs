#!/usr/bin/env node
/**
 * A phone a simulated reader can use: the built app in one headless Chrome
 * tab at phone size with touch, driven by plain HTTP requests, so that an
 * agent that sees only screenshots can tap, hold and slide its way through
 * the app as a person would (the test-reader rounds in
 * docs/real-book-test-report.md). Every action is logged with the task it
 * belongs to, so taps can be counted afterwards.
 *
 *   node e2e/simulated-reader.mjs --app <url> --port 9301 --out <dir> [--setting key=value ...]
 *                                 [--device phone|laptop] [--theme light|sepia|dark] [--text-size 22] [--book spanish|none]
 *
 * The app must already be served (vite preview of a build, base /hilight/).
 * `--setting` stores a localStorage entry before the app first loads, such as
 * hilight-unknown-choice=again. The Spanish test book is opened at the start,
 * unless --book none (the start page, with its starter books). --device laptop
 * is a 1280 × 800 window with a mouse and a keyboard instead of a phone.
 *
 * The rig (reading screen story R15) measures design rules 1 and 2 on every
 * action and logs them with it: `text` is how the page's words moved (a scroll
 * by the same amount for all, or a reflow when their places changed against
 * each other), with how far the word in focus ends up from the edge of what
 * covers the page; `pressed` is how far the button under the finger or pointer
 * moved, when it is still on screen.
 *
 * Requests (GET, numbers in CSS pixels of the 375 × 812 screen); each answers
 * with the path of a screenshot taken after the action:
 *   /tap?x=&y=              a finger tap
 *   /hold?x=&y=&ms=700      a finger held still, then lifted
 *   /slide?x1=&y1=&x2=&y2=  a finger put down and moved at once (selects a phrase along a line; a vertical one scrolls)
 *   /holdslide?x1=&y1=&x2=&y2=  held still for half a second, then moved (the level ring)
 *   /down?x=&y=&ms=700      a finger put down and kept down; the screenshot is taken after ms, the finger still down
 *   /move?x=&y=             the finger that is down moves there (in steps), still down
 *   /up                     the finger that is down lifts
 * On a laptop (--device laptop):
 *   /click?x=&y=            a left click
 *   /rightclick?x=&y=       a right click
 *   /drag?x1=&y1=&x2=&y2=   the left button held and moved (picks a phrase)
 *   /key?name=&shift=1      a key: ArrowRight, ArrowLeft, Escape, Enter, Tab, 1, 2, 3, a letter
 *   /type?text=             text typed into what has focus
 *   /shot                   only a screenshot
 *   /zoom?x=&y=&w=&h=       a screenshot of that part at twice the size
 *   /task?n=&note=          the reader starts task n (logged; no action)
 *   /say?text=              the reader thinks aloud (logged)
 * For the experimenter, not the reader: /state (saved words and phrases), /probe (scroll positions), /eval?js= (an expression in the page), /log.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Connection } from './lib/cdp.mjs';
import { findChrome, launchChrome } from './lib/chrome.mjs';
import { Page } from './lib/page.mjs';
import { writeBooks } from './fixtures/books.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const SETTLE_MS = 700;
const SLIDE_STEPS = 12;

/** The first paragraph's words with a short meaning each, so that every lookup there has an answer. */
const GLOSSARY = {
  vivía: ['Verb', 'lived (imperfect of vivir)'],
  en: ['Preposition', 'in, on, at'],
  una: ['Article', 'a, an (feminine)'],
  pequeña: ['Adjective', 'small, little (feminine)'],
  junto: ['Adjective', 'together; junto a: next to, beside'],
  al: ['Contraction', 'to the (a + el)'],
  río: ['Noun', 'river'],
  cada: ['Determiner', 'each, every'],
  mañana: ['Noun', 'morning; tomorrow'],
  abría: ['Verb', 'opened (imperfect of abrir)'],
  la: ['Article', 'the (feminine)'],
  ventana: ['Noun', 'window'],
  y: ['Conjunction', 'and'],
  miraba: ['Verb', 'looked at, watched (imperfect of mirar)'],
  el: ['Article', 'the (masculine)'],
  agua: ['Noun', 'water'],
  que: ['Pronoun', 'that, which, who'],
  corría: ['Verb', 'ran, flowed (imperfect of correr)'],
  despacio: ['Adverb', 'slowly'],
  entre: ['Preposition', 'between, among'],
  las: ['Article', 'the (feminine plural)'],
  piedras: ['Noun', 'stones (plural of piedra)'],
  tenía: ['Verb', 'had (imperfect of tener)'],
  un: ['Article', 'a, an (masculine)'],
  jardín: ['Noun', 'garden'],
  con: ['Preposition', 'with'],
  flores: ['Noun', 'flowers (plural of flor)'],
  amarillas: ['Adjective', 'yellow (feminine plural)'],
  árbol: ['Noun', 'tree'],
  viejo: ['Adjective', 'old'],
  daba: ['Verb', 'gave (imperfect of dar)'],
  sombra: ['Noun', 'shade, shadow'],
  verano: ['Noun', 'summer'],
  hermano: ['Noun', 'brother'],
  hablaba: ['Verb', 'spoke, talked (imperfect of hablar)'],
  poco: ['Adverb', 'little, not much'],
  taller: ['Noun', 'workshop'],
  relojes: ['Noun', 'clocks, watches (plural of reloj)'],
  arreglaba: ['Verb', 'repaired (imperfect of arreglar)'],
};

function fixtures() {
  const canned = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));
  for (const [word, [partOfSpeech, definition]] of Object.entries(GLOSSARY)) {
    canned.definitions[word] ??= { es: [{ partOfSpeech, language: 'Spanish', definitions: [{ definition, examples: [] }] }] };
  }
  return canned;
}

function options() {
  const args = process.argv.slice(2);
  const value = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const settings = {};
  args.forEach((arg, i) => {
    if (arg !== '--setting') return;
    const [key, ...rest] = args[i + 1].split('=');
    settings[key] = rest.join('=');
  });
  const theme = value('--theme');
  if (theme) settings['hilight-theme'] = theme;
  const textSize = value('--text-size');
  if (textSize) settings['hilight-text-size'] = textSize;
  return {
    app: value('--app'),
    port: Number(value('--port', '9301')),
    out: value('--out', join(tmpdir(), 'simulated-reader')),
    settings,
    laptop: value('--device', 'phone') === 'laptop',
    book: value('--book', 'spanish'),
  };
}

/** The screen of each device, in CSS pixels. */
const SCREENS = { phone: { width: 375, height: 812 }, laptop: { width: 1280, height: 800 } };

async function openDevice({ app, settings, laptop, book }) {
  const chrome = await launchChrome(process.env.CHROME_PATH ?? findChrome());
  const connection = await Connection.open(chrome.url);
  const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
  const origin = new URL(app).origin;
  const screen = laptop ? SCREENS.laptop : SCREENS.phone;
  const page = new Page(connection, { targetId, sessionId, mobile: !laptop, ...screen, origin, fixtures: fixtures() });
  await page.init();
  const stored = { 'hilight-first-hint': 'seen', ...settings };
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { for (const [k, v] of Object.entries(${JSON.stringify(stored)})) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch {}`,
  });
  await page.goto(app);
  const books = writeBooks(join(tmpdir(), `simulated-reader-books-${process.pid}`));
  if (book !== 'none') await page.openBook(books[book]);
  return { page, chrome, screen };
}

/**
 * Before an action: the places of the words on screen, and the button at the point the action presses (rule 2).
 * Read in the page; returned as plain data.
 */
function beforeAction(page, point) {
  return page.evaluate((p) => {
    const words = window.__e2e.words();
    const placed = [];
    for (const [i, w] of words.entries()) {
      const r = w.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && r.width > 0) placed.push([i, r.left, r.top]);
    }
    let pressed = null;
    if (p) {
      const button = document.elementFromPoint(p.x, p.y)?.closest('button, [role="button"], [role="tab"], a');
      if (button) {
        const r = button.getBoundingClientRect();
        pressed = { label: (button.getAttribute('aria-label') ?? button.textContent ?? '').trim().slice(0, 40), x: r.left, y: r.top };
      }
    }
    return { placed, pressed };
  }, point);
}

/** After an action: how the words moved (rule 1) and how far the pressed button moved, if it is still on screen (rule 2). */
function afterAction(page, before) {
  return page.evaluate((b) => {
    const words = window.__e2e.words();
    const shifts = [];
    for (const [i, x, y] of b.placed) {
      const w = words[i];
      if (!w) continue;
      const r = w.getBoundingClientRect();
      shifts.push([r.left - x, r.top - y]);
    }
    const median = (values) => (values.length ? values.map(Math.round).sort((a, c) => a - c)[Math.floor(values.length / 2)] : 0);
    // The common scroll: down the page, or sideways (vertical text scrolls from column to column).
    const scroll = median(shifts.map(([, dy]) => dy));
    const scrollX = median(shifts.map(([dx]) => dx));
    // A reflow: words moved against each other (more than a pixel apart from the common scroll).
    const reflowed = shifts.filter(([dx, dy]) => Math.abs(dy - scroll) > 1 || Math.abs(dx - scrollX) > 1).length;
    // The word or phrase in focus, and the clear space between it and what lies over the page: the panel under it on a
    // phone, or the card above or below it on a laptop. Below zero, the cover hides the word.
    // The word whose panel is open (.hl-pressed), else the outline around an open phrase.
    const focus = window.__e2e.root()?.querySelector('.hl-word.hl-pressed, .hl-phrase-outline') ?? null;
    const cover = document.querySelector('.hl-popup[role="dialog"], #desk, .text-sheet.open');
    let focusGap = null;
    if (focus && cover) {
      const f = focus.getBoundingClientRect();
      const c = cover.getBoundingClientRect();
      // Beside the word (a panel beside the columns of vertical text, a card beside its column): the space across.
      const beside = c.bottom > f.top && c.top < f.bottom && (c.left >= f.right || c.right <= f.left);
      if (beside) focusGap = Math.round(c.left >= f.right ? c.left - f.right : f.left - c.right);
      else focusGap = Math.round(c.top >= f.top ? c.top - f.bottom : f.top - c.bottom);
    }
    let pressed = null;
    if (b.pressed) {
      const same = [...document.querySelectorAll('button, [role="button"], [role="tab"], a')].find(
        (el) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40) === b.pressed.label && el.getBoundingClientRect().width > 0,
      );
      if (same) {
        const r = same.getBoundingClientRect();
        pressed = { label: b.pressed.label, moved: Math.round(Math.hypot(r.left - b.pressed.x, r.top - b.pressed.y)) };
      } else pressed = { label: b.pressed.label, moved: null };
    }
    return { text: { scroll, scrollX, reflowed, words: shifts.length, focusGap }, pressed };
  }, before);
}

/** Saved words and phrases, read from the app's databases. */
function readState(page) {
  return page.evaluate(async () => {
    const dump = (name) =>
      new Promise((resolve) => {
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
    const vocab = await dump('hilight-vocab');
    const phrases = await dump('hilight-phrases');
    const words = Object.values(vocab ?? {})
      .flat()
      .filter((row) => row && typeof row === 'object' && 'word' in row && 'level' in row)
      .map((row) => ({ word: row.word, level: row.level }));
    const saved = Object.values(phrases ?? {})
      .flat()
      .filter((row) => row && typeof row === 'object' && 'text' in row)
      .map((row) => ({ text: row.text, level: row.level }));
    return { words, phrases: saved };
  });
}

async function main() {
  const opts = options();
  mkdirSync(opts.out, { recursive: true });
  const logFile = join(opts.out, 'actions.jsonl');
  const { page, chrome, screen } = await openDevice(opts);
  let shots = 0;
  let task = 0;
  const log = (entry) => appendFileSync(logFile, `${JSON.stringify({ at: new Date().toISOString(), task, ...entry })}\n`);

  async function shot(clip = null) {
    await sleep(SETTLE_MS);
    const path = join(opts.out, `shot-${String(++shots).padStart(3, '0')}.png`);
    if (clip) {
      const { data } = await page.session.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
      writeFileSync(path, Buffer.from(data, 'base64'));
    } else {
      // The whole screen at half its CSS size: small enough to look at after every action.
      const { data } = await page.session.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, ...screen, scale: 0.5 } });
      writeFileSync(path, Buffer.from(data, 'base64'));
    }
    return path;
  }

  async function slide(x1, y1, x2, y2, holdMs) {
    await page.touch('touchStart', [{ x: x1, y: y1 }]);
    if (holdMs) await sleep(holdMs);
    for (let i = 1; i <= SLIDE_STEPS; i++) {
      await page.touch('touchMove', [{ x: x1 + ((x2 - x1) * i) / SLIDE_STEPS, y: y1 + ((y2 - y1) * i) / SLIDE_STEPS }]);
      await sleep(16);
    }
    await page.touch('touchEnd', []);
  }

  /** Where the finger is while it is kept down (/down, /move), or null. */
  let finger = null;

  async function down(q) {
    finger = { x: q.x, y: q.y };
    await page.touch('touchStart', [finger]);
    await sleep((q.ms ?? 700) - SETTLE_MS > 0 ? (q.ms ?? 700) - SETTLE_MS : 0);
  }

  async function move(q) {
    if (!finger) throw new Error('no finger is down: /down first');
    const from = finger;
    for (let i = 1; i <= SLIDE_STEPS; i++) {
      finger = { x: from.x + ((q.x - from.x) * i) / SLIDE_STEPS, y: from.y + ((q.y - from.y) * i) / SLIDE_STEPS };
      await page.touch('touchMove', [finger]);
      await sleep(16);
    }
  }

  async function up() {
    if (!finger) throw new Error('no finger is down');
    finger = null;
    await page.touch('touchEnd', []);
  }

  const actions = {
    down,
    move,
    up,
    tap: (q) => page.click(q.x, q.y),
    hold: (q) => page.longPress(q.x, q.y, { ms: q.ms ?? 700 }),
    slide: (q) => slide(q.x1, q.y1, q.x2, q.y2, 0),
    holdslide: (q) => slide(q.x1, q.y1, q.x2, q.y2, 550),
    click: (q) => page.click(q.x, q.y, { pointer: 'mouse' }),
    rightclick: (q) => page.rightClick(q.x, q.y),
    drag: (q) => drag(q.x1, q.y1, q.x2, q.y2),
    key: (q) => page.key(String(q.name), { shift: q.shift === 1 }),
    type: (q) => page.session.send('Input.insertText', { text: String(q.text ?? '') }),
  };

  async function drag(x1, y1, x2, y2) {
    await page.mouse('mouseMoved', x1, y1);
    await page.mouse('mousePressed', x1, y1, { button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= SLIDE_STEPS; i++) {
      await page.mouse('mouseMoved', x1 + ((x2 - x1) * i) / SLIDE_STEPS, y1 + ((y2 - y1) * i) / SLIDE_STEPS, { button: 'left', buttons: 1 });
      await sleep(16);
    }
    await page.mouse('mouseReleased', x2, y2, { button: 'left', buttons: 0, clickCount: 1 });
  }

  /** The point an action presses, for rule 2; none for keys, typing and moves. */
  const pressPoint = (name, q) => (['tap', 'click', 'hold', 'down', 'rightclick'].includes(name) ? { x: q.x, y: q.y } : null);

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
        const before = await beforeAction(page, pressPoint(name, q));
        await actions[name](q);
        const path = await shot();
        const rules = await afterAction(page, before);
        log({ action: name, ...q, shot: path, rules });
        return answer(200, path);
      }
      if (name === 'shot') return answer(200, await shot());
      if (name === 'zoom') {
        const path = await shot({ x: q.x, y: q.y, width: q.w, height: q.h });
        return answer(200, path);
      }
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
      // For the experimenter: an expression evaluated in the page, its value as JSON.
      if (name === 'eval') return answer(200, JSON.stringify(await page.evaluate((js) => (0, eval)(js), String(q.js ?? ''))));
      // For the experimenter: where the page and the reader's scroller stand.
      if (name === 'probe') {
        const where = await page.evaluate(() => {
          const scroller = window.__e2e.scroller();
          const root = document.scrollingElement;
          return { window: [scrollX, scrollY], root: [root.scrollLeft, root.scrollTop], scroller: scroller && [scroller.scrollLeft, scroller.scrollTop, scroller.scrollWidth, scroller.clientWidth], view: visualViewport && [visualViewport.offsetLeft, visualViewport.offsetTop, visualViewport.scale] };
        });
        return answer(200, JSON.stringify(where));
      }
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
  server.listen(opts.port, '127.0.0.1', () => console.log(`simulated reader's ${opts.laptop ? 'laptop' : 'phone'} on http://127.0.0.1:${opts.port}/, log ${logFile}`));
  const stop = async () => {
    server.close();
    await chrome.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

await main();
