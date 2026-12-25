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
 * On GitHub: .github/workflows/iphone-probe.yml (started by hand) runs this in a hosted Mac's iPhone simulator.
 */
import { execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGE_HELPERS } from '../../e2e/lib/page.mjs';
import { writeBooks } from '../../e2e/fixtures/books.mjs';
import { writeFullBook } from '../../e2e/fixtures/full-book.mjs';
import { inputAndroid, shootAndroid, turnAndroid } from './android.mjs';
import { longBookReader } from '../../e2e/fixtures/long-books.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const port = Number(value('--port', '4173'));
/** --device AndroidPhone or AndroidTablet: the emulator adb reaches, instead of the booted simulator. */
const android = value('--device', 'iPhone').startsWith('Android');
const out = resolve(value('--out', 'ios-probe-out'));
const VERSIONS = { now: resolve('dist'), before: resolve('dist-before') };
let dist = existsSync(VERSIONS.before) ? VERSIONS.before : VERSIONS.now;
/** The version a build names in its page (<meta name="build">). */
const buildOf = (folder) => readFileSync(join(folder, 'index.html'), 'utf8').match(/<meta name="build" content="(\w+)"/)?.[1] ?? null;
const SAFARI = 'com.apple.mobilesafari';
mkdirSync(out, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.epub': 'application/epub+zip' };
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
 * What a page that has stopped answering is doing: a probe asks for /probe/beat every BEAT_MS, and when the beats stop
 * for longer than SILENT_MS, macOS's own `sample` lists where the page's process is (Safari's code, by name; the app's
 * is only addresses). The lines that hold most of the time go to the server's log, as BUSY lines.
 */
const SILENT_MS = 1200;
const SAMPLE_SECONDS = 2;
const SAMPLES_AT_MOST = 8;
let lastBeat = null;
let samples = 0;
let askingWhy = false;
let lastTurn = Date.now();
setInterval(() => {
  const now = Date.now();
  if (now - lastTurn > SILENT_MS) console.log(`MAC PAUSED for ${now - lastTurn} ms until ${new Date(now).toISOString().slice(11, 19)}`);
  lastTurn = now;
  if (lastBeat === null || askingWhy || samples >= SAMPLES_AT_MOST || Date.now() - lastBeat < SILENT_MS) return;
  const largest = [...processes].sort(([, a], [, b]) => b.mb - a.mb)[0]?.[0];
  if (!largest) return;
  askingWhy = true;
  samples++;
  const silentFor = Date.now() - lastBeat;
  execFile('sample', [largest, String(SAMPLE_SECONDS)], { encoding: 'utf8', maxBuffer: 1e8 }, (error, text) => {
    askingWhy = false;
    console.log(`BUSY sample ${samples}, ${new Date().toISOString().slice(11, 19)}, silent for ${silentFor} ms${error ? `: ${error.message.slice(0, 200)}` : ''}`);
    for (const line of busiestLines(text ?? '')) console.log(`BUSY ${line}`);
  });
}, 250).unref();

/** The lines of a sample's call graph that hold at least a tenth of the main thread's time, and what was on top. */
function busiestLines(text) {
  const [graph, tops = ''] = text.split('Sort by top of stack');
  const lines = graph.split('\n').map((line) => ({ line, count: Number(/^[\s+!:|]*(\d+) /.exec(line)?.[1] ?? 0) }));
  const main = lines.findIndex(({ line }) => line.includes('com.apple.main-thread'));
  if (main === -1) return [];
  const next = lines.findIndex(({ line }, i) => i > main && / Thread_\w+/.test(line));
  const least = lines[main].count / 10;
  const busy = lines.slice(main, next === -1 ? undefined : next).filter(({ count }) => count >= least);
  return [...busy.slice(0, 160).map(({ line }) => line.replace(/\s*\[0x.*$/, '').replaceAll(/^[\s+!:|]+/g, (indent) => `${indent.length} `).slice(0, 200)), ...tops.split('\n').slice(0, 15)];
}

/** A report with the footprint added, and at the end every page process seen, with the highest each ever held. */
function withFootprint(text) {
  const report = JSON.parse(text);
  const { now, peak } = footprint;
  footprint.peak = now;
  const ended = ['done', 'error', 'split-whole'].includes(report.step);
  if (ended) appendFileSync(join(out, 'highest.log'), `${report.step}: ${JSON.stringify(Object.fromEntries(processes))}\n`);
  return JSON.stringify({ ...report, footprintNowMb: now, footprintPeakMb: peak, ...(ended && { processes: Object.fromEntries(processes) }) });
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

function body(request) {
  return new Promise((done) => {
    let text = '';
    request.on('data', (chunk) => (text += chunk));
    request.on('end', () => done(text));
  });
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://x');
  if (url.pathname === '/probe/helpers.js') return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(PAGE_HELPERS);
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
  // Put a version on the site (update-walk.js); answers with the build it names.
  if (url.pathname === '/probe/serve') {
    const folder = VERSIONS[url.searchParams.get('version')];
    if (!folder || !existsSync(folder)) return response.writeHead(404).end();
    dist = folder;
    return response.writeHead(200, { 'content-type': TYPES['.json'] }).end(JSON.stringify({ build: buildOf(folder) }));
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
  if (url.pathname === '/probe/probe.js') {
    // The workflow opens Safari again only when no page has asked for the probe (iphone-probe.yml).
    appendFileSync(join(out, 'page-opened'), `${new Date().toISOString()}\n`);
    return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(probe);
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
  // The page still answers (see SILENT_MS); `last` when the probe is done.
  if (url.pathname === '/probe/beat') {
    lastBeat = url.searchParams.has('last') ? null : Date.now();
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
  if (!url.pathname.startsWith('/hilight/')) return response.writeHead(302, { location: '/hilight/' }).end();
  let path = normalize(join(dist, decodeURIComponent(url.pathname.slice('/hilight/'.length))));
  if (!path.startsWith(dist)) return response.writeHead(403).end();
  // A built file of the other version is not on the site any more: missing, as there, never the page in its place.
  if (url.pathname.startsWith('/hilight/assets/') && !existsSync(path)) return response.writeHead(404).end();
  if (!existsSync(path) || statSync(path).isDirectory()) path = join(dist, 'index.html');
  let data = readFileSync(path);
  if (path.endsWith('.html')) {
    data = data.toString().replace('</head>', '<script src="/probe/helpers.js"></script><script src="/probe/probe.js"></script></head>');
  }
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
}).listen(port, () => console.log(`probe server on http://localhost:${port}/hilight/`));
