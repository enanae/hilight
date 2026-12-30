#!/usr/bin/env node
/**
 * A short chapter's end in the iPhone's own Safari, on a Mac with Xcode (thread "Fix the chapter end in short chapters",
 * 11 Dec 2026). Serves the built app (dist/) with probe.js added to its page; probe.js walks the reader to the end of
 * "Å telle dyr" in the Norwegian starter book, marks words with the word panel, opens and hides the chapter end, and
 * posts what it measures here. Each step's screenshot is taken from the booted simulator (xcrun simctl).
 *
 *   npx vite build && node tools/ios-probe/server.mjs [--port 4173] [--out ios-probe-out]
 *   xcrun simctl openurl booted http://localhost:4173/hilight/
 *
 * With an earlier version's build in dist-before/, that version is served first and the probe asks for dist/ later
 * (/probe/serve?version=now), as when a new version is put on the site (update-walk.js).
 *
 * dist/ is on the next port meanwhile, with a storage of its own: open-book.js times the two in turn there.
 *
 * On GitHub: .github/workflows/iphone-probe.yml (started by hand) runs this in a hosted Mac's iPhone simulator.
 */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import { basename, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { PAGE_HELPERS } from '../../e2e/lib/page.mjs';
import { writeBooks } from '../../e2e/fixtures/books.mjs';
import { writeFullBook } from '../../e2e/fixtures/full-book.mjs';
import { inputAndroid, shootAndroid, turnAndroid } from './android.mjs';
import { longBookReader } from '../../e2e/fixtures/long-books.mjs';
import { pageAnswer, wiktionaryAnswer } from '../../e2e/lib/network.mjs';
import { storeSomethingToRename, TEXT_FIELDS } from '../../e2e/lib/text-fields.mjs';
import { handIn } from './finger/order.mjs';
import { openingsIn } from './openings.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const port = Number(value('--port', '4173'));
/** --device AndroidPhone or AndroidTablet: the emulator adb reaches, instead of the booted simulator. */
const android = value('--device', 'iPhone').startsWith('Android');
const out = resolve(value('--out', 'ios-probe-out'));
/** With an earlier version in dist-before/, dist/ is on the next port too, so that a probe can time the two in turn (open-book.js). */
const besidePort = port + 1;
const VERSIONS = { now: resolve('dist'), before: resolve('dist-before') };
let dist = existsSync(VERSIONS.before) ? VERSIONS.before : VERSIONS.now;
/** The version a build names in its page (<meta name="build">). */
const buildOf = (folder) => readFileSync(join(folder, 'index.html'), 'utf8').match(/<meta name="build" content="(\w+)"/)?.[1] ?? null;
const SAFARI = 'com.apple.mobilesafari';
mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.epub': 'application/epub+zip' };
/** The scripts added to the app's page; the probe last, as it uses the others. */
const SCRIPTS = ['helpers.js', 'finger/page.js', 'finger/walk.js', 'text-fields.js', 'probe.js'];
/** The hand in the simulator (finger/Finger.swift), for the probes that act through it. */
const theHand = handIn(join(out, 'finger'));
/** Openings from the Home Screen, held step by step (openings.js). */
const openings = openingsIn(out, {
  hand: theHand,
  serve: (version) => (dist = VERSIONS[version]),
  report: (report) => {
    console.log(`REPORT ${JSON.stringify(report)}`);
    appendFileSync(join(out, 'report.jsonl'), `${JSON.stringify(report)}\n`);
  },
});
const wiktionary = JSON.parse(readFileSync(new URL('../../e2e/fixtures/wiktionary.json', import.meta.url), 'utf8'));
// --probe file-types.js walks another script (tools/ios-probe/<name>); probe.js by default.
const probe = readFileSync(new URL(`./${basename(value('--probe', 'probe.js'))}`, import.meta.url), 'utf8');
// Test files a probe can open (/probe/files/<name>): e2e/fixtures/files, and the e2e books made by books.mjs.
// With the well-used reader's backup and book (fixtures/full-book.mjs), for next-word.js.
const books = { ...writeBooks(join(tmpdir(), 'ios-probe-books')), ...writeFullBook(join(tmpdir(), 'ios-probe-books')) };
const testFile = (name) => [join(resolve('e2e/fixtures/files'), name), ...Object.values(books).filter((path) => basename(path) === name)].find((path) => existsSync(path));

/**
 * The memory of the simulator's Safari page (its WebKit WebContent processes, which run the page and its workers), in
 * MB: sampled every 200 ms, with the highest since the probe last asked (/probe/memory?reset=1). For the voice probe
 * (voice-memory.js): iOS closes a page that holds about 1 GB.
 */
const memory = { now: 0, peak: 0 };
// Which processes are the page's: Safari's by default; PROBE_PROCESS=--type=renderer to try a probe in Chrome.
const PROCESS_NAME = process.env.PROBE_PROCESS ?? 'WebKit.WebContent';
/** Each WebContent process seen, by process id: when first and last seen, so that a page given a new process shows. */
const processes = new Map();
/**
 * The footprint of the same processes, which is what iOS closes a page by (footprint.c), in MB: now, and the highest
 * since the last report. Added to every report as footprintNowMb and footprintPeakMb. Null where it cannot be read.
 */
const footprint = { now: null, peak: null };
const FOOTPRINT_TOOL = process.platform === 'darwin' ? buildFootprintTool() : null;
function buildFootprintTool() {
  const tool = join(tmpdir(), 'ios-probe-footprint');
  try {
    execFileSync('clang', ['-O2', '-o', tool, fileURLToPath(new URL('./footprint.c', import.meta.url))]);
    return tool;
  } catch (error) {
    console.log(`NO FOOTPRINT: ${error.message}`);
    return null;
  }
}
const megabytes = (bytes) => Math.round(Number(bytes) / 1024 / 1024);
function sampleFootprint(pids) {
  if (!FOOTPRINT_TOOL || pids.length === 0) return;
  execFile(FOOTPRINT_TOOL, pids, { encoding: 'utf8' }, (error, out) => {
    if (error) return;
    const found = out.trim().split('\n').filter(Boolean).map((line) => line.split(' '));
    for (const [pid, now, highest] of found) processes.set(pid, { ...processes.get(pid), footprintMb: megabytes(now), highestFootprintMb: megabytes(highest) });
    if (found.length === 0) return;
    footprint.now = Math.max(...found.map(([, now]) => megabytes(now)));
    footprint.peak = Math.max(footprint.peak ?? 0, footprint.now);
  });
}

let sampling = false;
function sampleMemory() {
  if (sampling) return;
  sampling = true;
  // Asked without waiting, so that the server answers the page while ps runs.
  execFile('ps', ['-axo', 'rss=,pid=,command='], { encoding: 'utf8' }, (error, out) => {
    sampling = false;
    if (error) return;
    const lines = out.split('\n').filter((line) => line.includes(PROCESS_NAME));
    const now = new Date().toISOString().slice(11, 19);
    for (const line of lines) {
      const pid = line.trim().split(/\s+/)[1];
      const seen = processes.get(pid) ?? { first: now };
      processes.set(pid, { ...seen, last: now, mb: Math.round(Number(line.trim().split(/\s+/)[0]) / 1024) });
    }
    sampleFootprint(lines.map((line) => line.trim().split(/\s+/)[1]));
    memory.now = Math.round(Math.max(0, ...lines.map((line) => Number(line.trim().split(/\s+/)[0]) / 1024)));
    memory.peak = Math.max(memory.peak, memory.now);
  });
}
if (process.platform === 'darwin' || process.env.PROBE_PROCESS) {
  setInterval(sampleMemory, 250).unref();
  // A line a second in memory.log, so that a page closed by iOS shows what it held just before.
  setInterval(() => appendFileSync(join(out, 'memory.log'), `${new Date().toISOString().slice(11, 19)} ${memory.now} ${footprint.now ?? '-'}\n`), 1000).unref();
}

/**
 * Whether a page that stopped answering was at work or waiting for its turn on an overloaded Mac: a probe asks for
 * /probe/beat a few times a second, and after a silence longer than SILENT_MS the server's log says how long it was and
 * how much processor time the page's process got meanwhile. About as much as the silence: the page was busy. Far less:
 * the Mac gave it no time. MAC PAUSED is a silence of the server itself.
 */
const SILENT_MS = 1200;
let lastBeat = null;
let lastTurn = Date.now();
setInterval(() => {
  const now = Date.now();
  if (now - lastTurn > SILENT_MS) console.log(`MAC PAUSED for ${now - lastTurn} ms until ${new Date(now).toISOString().slice(11, 19)}, load ${loadavg()[0].toFixed(1)}`);
  lastTurn = now;
}, 250).unref();

/** The page process that holds the most memory: the reader's page, not the empty ones Safari keeps ready. */
const readersProcess = () => [...processes].sort(([, a], [, b]) => b.mb - a.mb)[0]?.[0];

/** The processor time a process has had, in ms, from ps's minutes:seconds.hundredths. */
const processorTime = (pid) =>
  new Promise((done) => {
    execFile('ps', ['-o', 'time=', '-p', pid], { encoding: 'utf8' }, (error, text) => {
      const [seconds, ...larger] = error ? [] : text.trim().split(':').reverse();
      done(seconds === undefined ? null : Math.round((Number(seconds) + larger.reduce((sum, part, i) => sum + Number(part) * 60 ** (i + 1), 0)) * 1000));
    });
  });

/** The page answers again: its silence is told, if it was a long one. */
async function heard() {
  const now = Date.now();
  const before = lastBeat;
  const pid = readersProcess();
  lastBeat = { at: now, pid, used: null };
  const beat = lastBeat;
  if (pid) beat.used = await processorTime(pid);
  if (!before || now - before.at < SILENT_MS || before.pid !== pid || before.used === null || beat.used === null) return;
  console.log(`SILENT for ${now - before.at} ms until ${new Date(now).toISOString().slice(11, 19)}, processor time ${beat.used - before.used} ms, load ${loadavg()[0].toFixed(1)}`);
}

/** The footprint of each page process still there, in MB, by process id: two tabs have one each (two-tabs.js). */
function pagesNow() {
  const latest = [...processes.values()].map(({ last }) => last).sort().at(-1);
  return Object.fromEntries([...processes].filter(([, seen]) => seen.last === latest && seen.footprintMb !== undefined).map(([pid, seen]) => [pid, seen.footprintMb]));
}

/** A report with the footprint added, and at the end every page process seen, with the highest each ever held. */
function withFootprint(text) {
  const report = JSON.parse(text);
  const { now, peak } = footprint;
  footprint.peak = now;
  const ended = ['done', 'error', 'split-whole'].includes(report.step);
  if (ended) appendFileSync(join(out, 'highest.log'), `${report.step}: ${JSON.stringify(Object.fromEntries(processes))}\n`);
  return JSON.stringify({ ...report, footprintNowMb: now, footprintPeakMb: peak, pages: pagesNow(), ...(ended && { processes: Object.fromEntries(processes) }) });
}

/** How many times a page has asked for the probe. */
const pagesOpened = () => (existsSync(join(out, 'page-opened')) ? readFileSync(join(out, 'page-opened'), 'utf8').split('\n').length : 0);

const simctl = (...command) =>
  new Promise((done) => {
    execFile('xcrun', ['simctl', ...command], (error) => {
      if (error) console.log(`SIMCTL FAILED ${command[0]}: ${error.message}`);
      done();
    });
  });

/**
 * Now and then Safari waits for ever for a file of the page, and a walk (finger/walk.js) never starts: the whole run was
 * then lost (28 Dec 2026). Safari is started again while no first report has come. The hand waits ten minutes for its
 * first order (Finger.swift), so this is tried twice, within that time.
 */
const NO_REPORT_MS = 4 * 60 * 1000;
let addressOpened = null;
let startsAgainLeft = 2;
function startAgainWithoutReport() {
  if (startsAgainLeft === 0 || existsSync(join(out, 'report.jsonl'))) return;
  startsAgainLeft--;
  console.log(`NO REPORT after ${NO_REPORT_MS / 60000} minutes: Safari is started again`);
  setTimeout(startAgainWithoutReport, NO_REPORT_MS).unref();
  void simctl('terminate', 'booted', 'com.apple.mobilesafari').then(() => simctl('openurl', 'booted', addressOpened));
}
/** The time counts from the first page opened; only walks report within it, whatever they do. */
function noteOpened(address) {
  if (addressOpened !== null || !probe.includes('window.walk') || process.platform !== 'darwin') return;
  addressOpened = address;
  setTimeout(startAgainWithoutReport, NO_REPORT_MS).unref();
}

/**
 * Closes Safari and opens it again on the page it had, as a reader does; if no page comes in 40 s, opens the address.
 * Another app is opened first: a reader leaves Safari before closing it, so the page is told that it is hidden.
 */
async function closeAndReopenSafari(address) {
  const before = pagesOpened();
  await simctl('launch', 'booted', 'com.apple.Preferences');
  await new Promise((done) => setTimeout(done, 4000));
  await simctl('terminate', 'booted', SAFARI);
  await new Promise((done) => setTimeout(done, 4000));
  await simctl('launch', 'booted', SAFARI);
  setTimeout(() => {
    if (pagesOpened() > before) return;
    console.log('REOPEN: no page after 40 s');
    void simctl('openurl', 'booted', address);
  }, 40_000);
}

const FILM = join(out, 'film.mov');
let camera = null;
/** Answers once the simulator says that it films ("Recording started"): on a busy Mac that takes ten seconds. */
function startFilm() {
  camera = spawn('xcrun', ['simctl', 'io', 'booted', 'recordVideo', '--codec=h264', '--force', FILM]);
  return new Promise((filming, failed) => {
    camera.once('error', failed);
    camera.once('exit', (code) => failed(new Error(`the camera stopped (${code})`)));
    camera.stderr.on('data', (said) => /started/i.test(said) && filming());
  });
}
/** Ends the film and writes each picture of it that differs from the one before, named by its time. */
async function picturesOfFilm(name) {
  const ended = once(camera, 'exit');
  camera.kill('SIGINT');
  await ended;
  await promisify(execFile)('swift', [fileURLToPath(new URL('./film-pictures.swift', import.meta.url)), FILM, join(out, name)]);
}

function body(request) {
  return new Promise((done) => {
    let text = '';
    request.on('data', (chunk) => (text += chunk));
    request.on('end', () => done(text));
  });
}

/** The part of the service worker a run is measured without, to tell which part holds memory: all of it, its answers to requests, or its copies for offline use. */
let leftOut = null;
/** The pack the run was started with: an app opened from the Home Screen starts at an address without it (home-screen-top.js). */
let packAsked = '';
function answerServiceWorker(response) {
  if (leftOut === 'nosw') return response.writeHead(404).end();
  const [part, nothing] = leftOut === 'nofetch' ? ["addEventListener('fetch'", "addEventListener('nofetch'"] : ["type === 'keep'", "type === 'nokeep'"];
  const script = readFileSync(join(dist, 'sw.js'), 'utf8');
  if (!script.includes(part)) throw new Error(`sw.js holds no ${part}`);
  return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(script.replace(part, nothing));
}

const LARGE = 1_000_000;
/** Two tabs: name in the log what the service worker asks for by itself, and every large file, with the time each was sent. */
function noteFile(request, response, path) {
  const byWorker = /\/sw\.js$/.test(request.headers.referer ?? '');
  response.on('finish', () => {
    const size = Number(response.getHeader('content-length')) || statSync(join(dist, path), { throwIfNoEntry: false })?.size || 0;
    if (byWorker || size > LARGE) console.log(`FILE ${new Date().toISOString().slice(11, 19)} ${byWorker ? 'worker' : 'page'} ${path} ${size}`);
  });
}

async function answer(request, response) {
  const url = new URL(request.url, 'http://x');
  if (value('--probe') === 'two-tabs.js') noteFile(request, response, url.pathname.replace(/^\/hilight\//, ''));
  // What to leave out of the app's service worker is the end of the pack's name (two-tabs.js).
  leftOut = /-(nosw|nofetch|nokeep)\b/.exec(url.searchParams.get('pack') ?? '')?.[1] ?? leftOut;
  packAsked = url.searchParams.get('pack') ?? packAsked;
  if (url.pathname === '/probe/pack') return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify({ pack: packAsked }));
  if (leftOut && url.pathname.endsWith('/sw.js')) return answerServiceWorker(response);
  if (url.pathname === '/probe/helpers.js') return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(PAGE_HELPERS);
  if (['/probe/finger/page.js', '/probe/finger/walk.js'].includes(url.pathname)) {
    return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(readFileSync(new URL(`./finger/${basename(url.pathname)}`, import.meta.url)));
  }
  if (url.pathname === '/probe/text-fields.js') {
    return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(`window.__textFields = { fields: ${JSON.stringify(TEXT_FIELDS)}, storeSomethingToRename: ${storeSomethingToRename} };`);
  }
  if (url.pathname === '/probe/finger') {
    const answer = request.method === 'POST' ? theHand.take(JSON.parse(await body(request))) : theHand.answerTo(Number(url.searchParams.get('answer')));
    return response.writeHead(answer ? 200 : 202, { 'content-type': TYPES['.json'] }).end(JSON.stringify(answer));
  }
  // One of the browser tests' books by its name there (e2e/fixtures/books.mjs).
  if (url.pathname.startsWith('/probe/book/')) {
    const path = books[basename(url.pathname)];
    return path ? response.writeHead(200, { 'content-type': TYPES['.epub'] }).end(readFileSync(path)) : response.writeHead(404).end();
  }
  // Wiktionary's answer in the browser tests, for a probe that must see the same definitions every time.
  if (url.pathname === '/probe/wiktionary') {
    const asked = new URL(url.searchParams.get('url'));
    const [status, answer] = asked.pathname === '/w/api.php' ? pageAnswer(asked, wiktionary) : wiktionaryAnswer(asked, wiktionary);
    return response.writeHead(status, { 'content-type': TYPES['.json'] }).end(JSON.stringify(answer));
  }
  if (url.pathname.startsWith('/probe/files/')) {
    const path = testFile(basename(decodeURIComponent(url.pathname)));
    return path ? response.writeHead(200, { 'content-type': 'application/octet-stream' }).end(readFileSync(path)) : response.writeHead(404).end();
  }
  // The built files whose names hold ?match= (kiwi-alone.js finds Kiwi's worker and WebAssembly by it).
  // The workers of kiwi-parts.js and eight-actions.js, and the kiwi-nlp package that kiwi-parts.js builds Kiwi from.
  if (['/probe/kiwi-parts.worker.js', '/probe/clock.worker.js'].includes(url.pathname)) {
    return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(readFileSync(new URL(`./${basename(url.pathname)}`, import.meta.url)));
  }
  if (url.pathname.startsWith('/probe/kiwi-nlp/')) {
    const file = normalize(join(resolve('node_modules/kiwi-nlp/dist'), url.pathname.slice('/probe/kiwi-nlp/'.length)));
    if (!file.startsWith(resolve('node_modules/kiwi-nlp/dist')) || !existsSync(file)) return response.writeHead(404).end();
    return response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  }
  if (url.pathname === '/probe/assets') {
    const match = url.searchParams.get('match') ?? '';
    const names = readdirSync(join(dist, 'assets')).filter((name) => name.includes(match) && !name.endsWith('.map'));
    return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify(names));
  }
  if (url.pathname === '/probe/processes') {
    return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify({ processes: Object.fromEntries(processes) }));
  }
  // Close the page as iOS does when it holds too much memory (close-partway.js): its page processes are killed. Safari
  // then loads the page again by itself, as a reader sees it; if no page asked for the probe within 15 s, the address
  // is opened as a reader would open it again.
  if (url.pathname === '/probe/kill-page') {
    response.writeHead(204).end();
    const again = url.searchParams.get('reopen');
    const before = pagesOpened();
    setTimeout(() => {
      const pids = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' }).split('\n').filter((line) => line.includes(PROCESS_NAME)).map((line) => line.trim().split(/\s+/)[0]);
      console.log(`KILL PAGE ${pids.join(' ')} at ${memory.now} MB`);
      for (const pid of pids) {
        try {
          process.kill(Number(pid), 'SIGKILL');
        } catch (error) {
          console.log(`KILL FAILED ${pid}: ${error.message}`);
        }
      }
      setTimeout(() => {
        if (pagesOpened() > before || !again) return;
        console.log('REOPEN: no page after 15 s');
        execFile('xcrun', ['simctl', 'openurl', 'booted', again], () => {});
      }, 15_000);
    }, 500);
    return;
  }
  // Open an address as a link from another app does: Safari shows it in a new tab (two-tabs.js).
  if (url.pathname === '/probe/open-tab') {
    response.writeHead(204).end();
    void simctl('openurl', 'booted', url.searchParams.get('address'));
    return;
  }
  // Close one page process, as iOS does with a tab out of sight when memory runs short (two-tabs.js).
  if (url.pathname === '/probe/kill-process') {
    const pid = url.searchParams.get('pid');
    if (processes.has(pid)) process.kill(Number(pid), 'SIGKILL');
    console.log(`KILL ${pid}: ${processes.has(pid)}`);
    return response.writeHead(204).end();
  }
  // Put a version on the site (update-walk.js); answers with the build it names.
  if (url.pathname === '/probe/serve') {
    const folder = VERSIONS[url.searchParams.get('version')];
    if (!folder || !existsSync(folder)) return response.writeHead(404).end();
    dist = folder;
    return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify({ build: buildOf(folder) }));
  }
  if (url.pathname === '/probe/appearance') {
    await openings.appearance(url.searchParams.get('look'));
    return response.writeHead(204).end();
  }
  if (url.pathname === '/probe/openings') {
    response.writeHead(204).end();
    const updated = [1, 2, 3].map((n) => ({ name: `updated-${n}`, version: 'now' }));
    void openings.walk(existsSync(VERSIONS.before) ? [{ name: 'installed', version: 'before' }, ...updated] : [{ name: 'installed', version: 'now' }]);
    return;
  }
  if (url.pathname === '/probe/close-safari') {
    response.writeHead(204).end();
    void closeAndReopenSafari(url.searchParams.get('address') ?? `http://localhost:${port}/hilight/`);
    return;
  }
  if (url.pathname === '/probe/memory') {
    const answer = { ...memory };
    if (url.searchParams.has('reset')) memory.peak = memory.now;
    return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify(answer));
  }
  // The long-book reader's backup (long-book.js): a book of about a million characters and 30,000 saved words.
  if (url.pathname === '/probe/long-book.json') {
    const { backup } = longBookReader(url.searchParams.get('language') ?? 'es', { words: Number(url.searchParams.get('words') ?? 30_000), distinct: url.searchParams.has('distinct'), packUsed: url.searchParams.has('used') });
    return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify(backup));
  }
  // The same kind of book alone, as a file to open (two-tabs.js): every paragraph its own, as in a real book.
  if (url.pathname === '/probe/long-book.epub') {
    const { backup } = longBookReader(url.searchParams.get('language') ?? 'ko', { words: 1, distinct: true });
    return response.writeHead(200, { 'content-type': TYPES['.epub'] }).end(Buffer.from(backup.books[0].data, 'base64'));
  }
  if (url.pathname === '/probe/probe.js') {
    // The workflow opens Safari again only when no page has asked for the probe (iphone-probe.yml).
    appendFileSync(join(out, 'page-opened'), `${new Date().toISOString()}\n`);
    return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(probe);
  }
  // Another page, for a reader who leaves HiLight in the same tab (leave-and-return.js): it goes on to `next`, or back.
  if (url.pathname === '/probe/away') {
    const goOn = url.searchParams.has('back') ? 'history.back()' : `location.href = ${JSON.stringify(url.searchParams.get('next')).replaceAll('<', '\\u003c')}`;
    return response.writeHead(200, { 'content-type': TYPES['.html'] }).end(`<!doctype html><title>Away</title><p>Another page</p><script>setTimeout(() => { ${goOn}; }, 1500);</script>`);
  }
  if (url.pathname === '/probe/report') {
    const text = withFootprint(await body(request));
    console.log(`REPORT ${text}`);
    // A language pack that did not load leaves the memory low for the wrong reason: say so where it cannot be missed
    // (22 Dec 2026: runs that served Kiwi a file of another size were read as a memory saving).
    if (/language pack/i.test(text) && /Could not/i.test(text)) console.log('PACK NOT LOADED: the figures of this run are without the language pack');
    appendFileSync(join(out, 'report.jsonl'), `${text}\n`);
    return response.writeHead(204).end();
  }
  // Turn the simulator a quarter to the left (places-beside.js). simctl has no command for it: Simulator's own shortcut.
  if (url.pathname === '/probe/turn') {
    response.writeHead(204).end();
    if (android) return void turnAndroid().catch((error) => console.log(`TURN FAILED: ${error.message}`));
    const script = ['tell application "Simulator" to activate', 'delay 2', 'tell application "System Events" to key code 123 using command down'];
    execFile('osascript', script.flatMap((line) => ['-e', line]), (error) => error && console.log(`TURN FAILED: ${error.message}`));
    return;
  }
  // A finger, the keyboard or a key on an Android device (android-walk.js); answered once it is done.
  if (url.pathname === '/probe/input') {
    if (android) await inputAndroid(url.searchParams).catch((error) => console.log(`INPUT FAILED: ${error.message}`));
    return response.writeHead(204).end();
  }
  // The page still answers (see heard); `last` when the probe is done.
  if (url.pathname === '/probe/beat') {
    if (url.searchParams.has('last')) lastBeat = null;
    else void heard();
    return response.writeHead(204).end();
  }
  if (url.pathname === '/probe/shot') {
    const name = (url.searchParams.get('name') ?? 'shot').replace(/[^\w-]/g, '');
    try {
      if (android) shootAndroid(join(out, `${name}.png`));
      else execFileSync('xcrun', ['simctl', 'io', 'booted', 'screenshot', join(out, `${name}.png`)]);
    } catch (error) {
      console.log(`SHOT FAILED ${name}: ${error.message}`);
    }
    return response.writeHead(204).end();
  }
  // A film of the simulator's screen: ?start, answered once it films, then ?name=, answered once its pictures are in the folder (film-pictures.swift).
  if (url.pathname === '/probe/film') {
    const done = url.searchParams.has('start') ? startFilm() : picturesOfFilm((url.searchParams.get('name') ?? 'film').replace(/[^\w-]/g, ''));
    await done.catch((error) => console.log(`FILM FAILED: ${error.message}`));
    return response.writeHead(204).end();
  }
  if (url.pathname === '/hilight/') noteOpened(`http://localhost:${request.socket.localPort}${request.url}`);
  if (!url.pathname.startsWith('/hilight/')) return response.writeHead(302, { location: '/hilight/' }).end();
  await openings.letThrough(url.pathname);
  const site = request.socket.localPort === besidePort ? VERSIONS.now : dist;
  let path = normalize(join(site, decodeURIComponent(url.pathname.slice('/hilight/'.length))));
  if (!path.startsWith(site)) return response.writeHead(403).end();
  // A built file of the other version is not on the site any more: missing, as there, never the page in its place.
  if (url.pathname.startsWith('/hilight/assets/') && !existsSync(path)) return response.writeHead(404).end();
  if (!existsSync(path) || statSync(path).isDirectory()) path = join(site, 'index.html');
  let data = readFileSync(path);
  if (path.endsWith('.html')) {
    data = data.toString().replace('</head>', `${SCRIPTS.map((src) => `<script src="/probe/${src}"></script>`).join('')}</head>`);
  }
  // Not no-store: a browser keeps no such page for Back, as it does HiLight's own (leave-and-return.js).
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(data);
}
const server = createServer(answer);
const besideServer = createServer(answer);
// Closed after Node's usual 5 seconds, a connection that Safari was just about to use again lost the page's order to the
// finger ("Load failed", 26 Dec 2026).
for (const each of [server, besideServer]) each.keepAliveTimeout = 10 * 60 * 1000;
server.listen(port, () => console.log(`probe server on http://localhost:${port}/hilight/`));
if (dist === VERSIONS.before) besideServer.listen(besidePort);
