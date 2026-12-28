#!/usr/bin/env node
/**
 * Looks for what makes a tab of Safari on a Mac lose the sound of the downloaded voices (Ane, 27 Dec 2026): opens
 * HiLight in a window that Safari keeps for automation, with storage of its own, does what a reader does in a random
 * order, presses Listen after each step, and compares what the page says it plays with what the Mac plays.
 *
 *   node tools/mac-safari/night.mjs --app <built app>[,<built app>...] --until 06:30 --out <folder> --listener <program>
 *
 * --app       folders with a built app, taken in turn, one for each round
 * --listener  a program that prints "<time in ms> <loudness in dB>" for each 100 ms of what the Mac plays
 *             (`listen`), and hides Safari or shows it again (`hide`, `show`)
 * --driver    the driver's program, for trying the walk in another browser; --longest-away <minutes>, --rounds <n>;
 *             --steps <step>,<step>... in this order instead of a random one; --often <step> takes that one half of the time
 *
 * In the folder: log.jsonl, one line for each step. A line with "silent": true is what this looks for.
 */
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { PAGE_HELPERS } from '../../e2e/lib/page.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const { values: options } = parseArgs({
  options: {
    app: { type: 'string' },
    until: { type: 'string', default: '06:30' },
    out: { type: 'string', default: 'night' },
    listener: { type: 'string' },
    driver: { type: 'string', default: 'safaridriver' },
    steps: { type: 'string' },
    often: { type: 'string' },
    port: { type: 'string', default: '4860' },
    rounds: { type: 'string', default: '1000' },
    'longest-away': { type: 'string', default: '15' },
  },
});
const APPS = options.app.split(',').map((folder) => resolve(folder));
const PORT = Number(options.port);
const DRIVER_PORT = PORT + 1;
const HEARD_ABOVE_DB = -50;
const STEPS_IN_A_ROUND = 14;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

mkdirSync(options.out, { recursive: true });
const log = (line) => {
  const text = JSON.stringify({ time: new Date().toLocaleTimeString('en-GB'), ...line });
  console.log(text);
  appendFileSync(join(options.out, 'log.jsonl'), `${text}\n`);
};

/** When to stop: the next time the clock says `until`. */
function endOfTheNight() {
  const [hours, minutes] = options.until.split(':').map(Number);
  const end = new Date();
  end.setHours(hours, minutes, 0, 0);
  if (end < new Date()) end.setDate(end.getDate() + 1);
  return end.getTime();
}

// ---- The app, served as it is built, with what watches the sounds put in first ----

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.epub': 'application/epub+zip' };
let served = APPS[0];
http
  .createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).replace(/^\/hilight\//, '');
    const send = (type, body) => response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
    if (path === '__helpers.js') return send('text/javascript', PAGE_HELPERS);
    if (path === '__watch.js') return send('text/javascript', readFileSync(join(HERE, 'watch.js')));
    if (path === '/empty') return send('text/html', '<!doctype html><title>Another tab</title>');
    // The service worker fetches the page by its own name.
    if (path === '' || path === 'index.html') return send('text/html', readFileSync(join(served, 'index.html'), 'utf8').replace('</head>', '<script src="/hilight/__helpers.js"></script><script src="/hilight/__watch.js"></script></head>'));
    const file = join(served, path);
    if (!file.startsWith(served) || !existsSync(file) || statSync(file).isDirectory()) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(file).pipe(response);
  })
  .listen(PORT, '127.0.0.1');

// ---- What the Mac plays ----

const heard = [];
if (options.listener) {
  const listener = spawn(options.listener, ['listen']);
  listener.stderr.on('data', (text) => log({ listener: String(text).trim() }));
  listener.on('exit', (code) => log({ listener: `ended with ${code}` }));
  createInterface({ input: listener.stdout }).on('line', (line) => {
    const [at, db] = line.split(' ').map(Number);
    heard.push([at, db]);
    if (heard.length > 2000) heard.shift();
  });
}
const readings = (from, to) => heard.filter(([at]) => at >= from && at <= to).map(([, db]) => db);
const loudest = (from, to) => Math.max(-120, ...readings(from, to));
const safari = (what) => options.listener && execFileSync(options.listener, [what]);

// ---- Safari ----

let session = null;
async function ask(method, path, body) {
  const response = await fetch(`http://127.0.0.1:${DRIVER_PORT}${path}`, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), signal: AbortSignal.timeout(120_000) });
  const { value } = await response.json();
  if (value?.error) throw new Error(`${value.error}: ${String(value.message).slice(0, 300)}`);
  return value;
}
const inSession = (method, path, body) => ask(method, `/session/${session}${path}`, body);
const evaluate = (code, ...args) => inSession('POST', '/execute/sync', { script: `return (${code})(...arguments)`, args });
async function until(code, what, seconds = 20, ...args) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(200)) {
    const value = await evaluate(code, ...args).catch(() => null);
    if (value) return value;
  }
  throw new Error(`not found: ${what}. On the page: ${await evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 250)).catch(() => '')}`);
}
/** A real press of the mouse in the page. The driver counts in the window's points, not the page's pixels, where Safari zooms pages. */
async function press({ x, y }) {
  const zoom = await evaluate(() => outerWidth / innerWidth);
  const at = { type: 'pointerMove', duration: 50, x: Math.round(x * zoom), y: Math.round(y * zoom) };
  await inSession('POST', '/actions', { actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [at, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, { type: 'pointerUp', button: 0 }] }] });
  await sleep(900);
}
const centreOf = (find) => `(...args) => { const el = (${find})(...args); if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }`;
async function pressOn(find, what, seconds, ...args) {
  await until(centreOf(find), what, seconds, ...args);
  await sleep(300);
  await press(await until(centreOf(find), what, seconds, ...args));
}
const pressButton = (name, within, { partial = false, seconds = 15 } = {}) => pressOn('(name, within, partial) => window.__e2e.button(name, within ?? document, partial)', name, seconds, name, within ?? null, partial);

async function openSafari() {
  const { sessionId } = await ask('POST', '/session', { capabilities: { alwaysMatch: options.driver.includes('chrome') ? { 'goog:chromeOptions': { binary: process.env.CHROME, args: ['--headless=new', '--no-sandbox'] } } : { browserName: 'safari' } } });
  session = sessionId;
  await inSession('POST', '/window/rect', { x: 60, y: 60, width: 1280, height: 860 });
}

// ---- What a reader does ----

async function openTheBook() {
  await until(() => document.querySelector('input[type="file"][accept*=".epub"]') !== null, 'the start page', 60);
  await evaluate(() => {
    void fetch('/hilight/starters/ar.epub')
      .then((response) => response.blob())
      .then((book) => {
        const files = new DataTransfer();
        files.items.add(new File([book], 'ar.epub', { type: 'application/epub+zip' }));
        const input = document.querySelector('input[type="file"][accept*=".epub"]');
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
  });
  await until(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), 'the book', 120);
  await sleep(3000);
}

const closeTheWord = async () => {
  if (await evaluate(() => window.__e2e.popup() !== null)) await pressButton('Close', '.hl-popup');
};

async function openAWord() {
  if (await evaluate(() => window.__e2e.popup() !== null)) return pressOn(() => document.querySelector('.panel-nav-next'), 'Next word');
  await until(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), 'the text');
  if (await evaluate(() => window.__e2e.words().filter((word) => window.__e2e.inView(word)).length < 5)) await evaluate(() => window.__e2e.words()[5].scrollIntoView({ block: 'center' }));
  await sleep(800);
  await pressOn(() => window.__e2e.words().filter((word) => window.__e2e.inView(word) && word.textContent.length > 2)[4], 'a word');
  await until(() => window.__e2e.popup() !== null, 'the word panel');
}

const setVoice = (choice) => async () => {
  await evaluate((voice) => localStorage.setItem('hilight-listen-voice', voice), choice);
  await inSession('POST', '/refresh', {});
  await until(() => document.querySelector('button') !== null, 'the page after a reload');
  await sleep(4000);
  if (await evaluate(() => window.__e2e.words().length === 0)) await openTheBook();
};

const away = (longest) => async () => {
  const minutes = Math.min(longest, Number(options['longest-away'])) * Math.random();
  safari('hide');
  await sleep(minutes * 60_000);
  safari('show');
  await sleep(1500);
  return { minutes: Math.round(minutes * 10) / 10 };
};

const STEPS = {
  'next word': async () => {},
  'another app for a moment': away(1),
  'another app for long': away(15),
  practice: async () => {
    await closeTheWord();
    await pressButton('Menu', '#footline');
    await pressButton('Practi', '#desk', { partial: true });
    await sleep(8000);
    const shown = await evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 120));
    await pressButton('Close', null);
    await sleep(1500);
    return { shown };
  },
  'next chapter': async () => {
    await closeTheWord();
    for (let i = 0; i < 4; i++) {
      await evaluate(() => window.__e2e.scroller().scrollTo(0, window.__e2e.scroller().scrollHeight));
      await sleep(500);
    }
    await pressOn(() => window.__e2e.root().querySelector('.hl-banner-row-end:not([hidden]) .hl-end-banner:not([hidden])'), 'Next chapter', 8);
    await sleep(4000);
  },
  'mark a word': async () => {
    if (await evaluate(() => window.__e2e.popup() === null)) await openAWord();
    await pressButton('Learning', '.hl-popup', { partial: true });
  },
  'another tab': async () => {
    const here = await inSession('GET', '/window');
    const { handle } = await inSession('POST', '/window/new', { type: 'tab' });
    await inSession('POST', '/window', { handle });
    await inSession('POST', '/url', { url: `http://localhost:${PORT}/empty` });
    await sleep(Math.random() * 60_000);
    await inSession('DELETE', '/window');
    await inSession('POST', '/window', { handle: here });
    await sleep(1500);
  },
  reload: setVoice('hilight'),
  "the device's voice": async () => {
    await setVoice('device')();
    await openAWord();
    await pressButton('Listen', '.hl-popup');
    await sleep(3000);
    await setVoice('hilight')();
  },
};

/** What the page played since `from`, and what the Mac played while it did. */
async function whatWasHeard(from) {
  await sleep(4000);
  const sounds = await evaluate((since) => window.__sounds.played.filter(({ at, seconds }) => at >= since && seconds > 0.1), from);
  // `readings` tells a silent Safari from a listener that has stopped.
  return sounds.map(({ at, ...sound }) => {
    const end = at + sound.seconds * 1000 + 400;
    return { ...sound, afterPressMs: at - from, heardDb: loudest(at, end), readings: readings(at, end).length, beforeDb: loudest(at - 600, at - 150) };
  });
}

async function listenAndHear() {
  await openAWord();
  const from = Date.now();
  await pressButton('Listen', '.hl-popup');
  const words = () => evaluate((since) => window.__sounds.played.some(({ at, seconds }) => at >= since && seconds > 0.1), from);
  for (const end = Date.now() + 60_000; Date.now() < end && !(await words()); ) await sleep(500);
  const sounds = await whatWasHeard(from);
  const messages = await evaluate(() => [...document.querySelectorAll('.message-line')].map((line) => line.textContent.replace(/\s+/g, ' ').trim()));
  return { sounds, messages, states: await evaluate(() => window.__sounds.states()) };
}
const isSilent = (sounds) => options.listener !== undefined && sounds.length > 0 && sounds.some(({ readings }) => readings > 0) && Math.max(...sounds.map(({ heardDb }) => heardDb)) < HEARD_ABOVE_DB;

/** The silent tab: is the same word heard from a new start, as a file, after a reload? */
async function lookCloser() {
  const inAPress = async (way) => {
    await evaluate((name) => addEventListener('click', () => void window.__sounds[name](), { once: true, capture: true }), way);
    const from = Date.now();
    await press({ x: 5, y: 400 });
    log({ silentTab: way, sounds: await whatWasHeard(from) });
  };
  if (await evaluate(() => window.__sounds.last !== null)) {
    for (const way of ['asFile', 'afresh', 'asFileAlone']) await inAPress(way);
    await sleep(30_000);
    await inAPress('asFile');
  } else {
    await sleep(30_000);
    log({ silentTab: 'the next word, half a minute later', ...(await listenAndHear()) });
  }
  await STEPS.reload();
  log({ silentTab: 'after a reload', ...(await listenAndHear()) });
}

async function getTheVoice() {
  await openAWord();
  const from = Date.now();
  await pressButton('Listen', '.hl-popup');
  await pressButton('Download', '.action-toast', { partial: true, seconds: 60 });
  await until((since) => window.__sounds.played.some(({ at, by, seconds }) => at >= since && by !== 'device' && seconds > 0.1), 'the downloaded voice', 600, from);
  log({ step: 'the voice is downloaded', sounds: await whatWasHeard(from) });
}

async function round(number) {
  served = APPS[number % APPS.length];
  log({ round: number, app: served });
  await openSafari();
  try {
    await inSession('POST', '/url', { url: `http://localhost:${PORT}/hilight/` });
    await evaluate((sounds) => {
      localStorage.setItem('hilight-first-hint', 'seen');
      localStorage.setItem('hilight-listen-voice', 'hilight');
      localStorage.setItem('hilight-sounds', sounds);
    }, pick(['on', 'off']));
    await inSession('POST', '/refresh', {});
    await openTheBook();
    await getTheVoice();
    for (let i = 0; i < STEPS_IN_A_ROUND && Date.now() < END; i++) {
      const step = options.steps ? options.steps.split(',')[i] : options.often && Math.random() < 0.5 ? options.often : pick(Object.keys(STEPS));
      if (!step) break;
      try {
        const more = await STEPS[step]();
        const result = await listenAndHear();
        const silent = isSilent(result.sounds);
        log({ step, ...more, silent, ...result });
        if (silent) {
          await lookCloser();
          return;
        }
      } catch (error) {
        log({ step, error: String(error).slice(0, 600) });
        await inSession('POST', '/refresh', {});
        await sleep(4000);
        if (await evaluate(() => window.__e2e.words().length === 0)) await openTheBook();
      }
    }
  } finally {
    safari('show');
    await inSession('DELETE', '').catch(() => {});
  }
}

const END = endOfTheNight();
const driver = spawn(options.driver, options.driver.includes('chrome') ? [`--port=${DRIVER_PORT}`] : ['-p', String(DRIVER_PORT)], { stdio: 'ignore' });
await sleep(2000);
let failed = 0;
for (let number = 0; number < Number(options.rounds) && Date.now() < END && failed < 5; number++) {
  try {
    await round(number);
    failed = 0;
  } catch (error) {
    failed++;
    log({ round: number, error: String(error).slice(0, 600) });
    await sleep(10_000);
  }
}
log({ end: true });
driver.kill();
process.exit();
