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
 *
 * The app must already be served (vite preview of a build, base /hilight/).
 * `--setting` stores a localStorage entry before the app first loads, such as
 * hilight-unknown-choice=again. The Spanish test book is opened at the start.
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
 *   /shot                   only a screenshot
 *   /zoom?x=&y=&w=&h=       a screenshot of that part at twice the size
 *   /task?n=&note=          the reader starts task n (logged; no action)
 *   /say?text=              the reader thinks aloud (logged)
 * For the experimenter, not the reader: /state (saved words and phrases), /log.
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
  return { app: value('--app'), port: Number(value('--port', '9301')), out: value('--out', join(tmpdir(), 'simulated-reader')), settings };
}

async function openPhone({ app, settings }) {
  const chrome = await launchChrome(process.env.CHROME_PATH ?? findChrome());
  const connection = await Connection.open(chrome.url);
  const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
  const origin = new URL(app).origin;
  const page = new Page(connection, { targetId, sessionId, mobile: true, width: 375, height: 812, origin, fixtures: fixtures() });
  await page.init();
  const stored = { 'hilight-first-hint': 'seen', ...settings };
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { for (const [k, v] of Object.entries(${JSON.stringify(stored)})) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch {}`,
  });
  await page.goto(app);
  const books = writeBooks(join(tmpdir(), `simulated-reader-books-${process.pid}`));
  await page.openBook(books.spanish);
  return { page, chrome };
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
  const { page, chrome } = await openPhone(opts);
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
      // The whole screen at CSS size (375 × 812): small enough to look at after every action.
      const { data } = await page.session.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 375, height: 812, scale: 0.5 } });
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
  server.listen(opts.port, '127.0.0.1', () => console.log(`simulated reader's phone on http://127.0.0.1:${opts.port}/, log ${logFile}`));
  const stop = async () => {
    server.close();
    await chrome.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

await main();
