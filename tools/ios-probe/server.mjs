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
import { longBookReader } from '../../e2e/fixtures/long-books.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const port = Number(value('--port', '4173'));
const out = resolve(value('--out', 'ios-probe-out'));
const dist = resolve('dist');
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

/** A report with the footprint added, and at the end every page process seen, with the highest each ever held. */
function withFootprint(text) {
  const report = JSON.parse(text);
  const { now, peak } = footprint;
  footprint.peak = now;
  const ended = ['done', 'error', 'split-whole'].includes(report.step);
  return JSON.stringify({ ...report, footprintNowMb: now, footprintPeakMb: peak, ...(ended && { processes: Object.fromEntries(processes) }) });
}

/** Whether getting-ready.html is served so that it gets a process of its own. */
let ownProcess = false;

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
  // For kiwi-parts.js: its worker, and the kiwi-nlp package it builds Kiwi from.
  if (url.pathname === '/probe/kiwi-parts.worker.js') {
    return response.writeHead(200, { 'content-type': TYPES['.js'] }).end(readFileSync(new URL('./kiwi-parts.worker.js', import.meta.url)));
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
    const opened = () => (existsSync(join(out, 'page-opened')) ? readFileSync(join(out, 'page-opened'), 'utf8').split('\n').length : 0);
    const before = opened();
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
        if (opened() > before || !again) return;
        console.log('REOPEN: no page after 15 s');
        execFile('xcrun', ['simctl', 'openurl', 'booted', again], () => {});
      }, 15_000);
    }, 500);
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
  if (url.pathname === '/probe/shot') {
    const name = (url.searchParams.get('name') ?? 'shot').replace(/[^\w-]/g, '');
    try {
      execFileSync('xcrun', ['simctl', 'io', 'booted', 'screenshot', join(out, `${name}.png`)]);
    } catch (error) {
      console.log(`SHOT FAILED ${name}: ${error.message}`);
    }
    return response.writeHead(204).end();
  }
  if (!url.pathname.startsWith('/hilight/')) return response.writeHead(302, { location: '/hilight/' }).end();
  let path = normalize(join(dist, decodeURIComponent(url.pathname.slice('/hilight/'.length))));
  if (!path.startsWith(dist)) return response.writeHead(403).end();
  if (!existsSync(path) || statSync(path).isDirectory()) path = join(dist, 'index.html');
  let data = readFileSync(path);
  // ?pack=…-coop: the page that splits a book first (getting-ready.html) is served with Cross-Origin-Opener-Policy,
  // which has Safari run it in a process of its own, ended when the app opens again.
  if (path.endsWith('index.html') && url.searchParams.has('pack')) ownProcess = url.searchParams.get('pack').endsWith('-coop');
  const headers = path.endsWith('getting-ready.html') && ownProcess ? { 'cross-origin-opener-policy': 'same-origin' } : {};
  if (path.endsWith('.html')) {
    data = data.toString().replace('</head>', '<script src="/probe/helpers.js"></script><script src="/probe/probe.js"></script></head>');
  }
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store', ...headers }).end(data);
}).listen(port, () => console.log(`probe server on http://localhost:${port}/hilight/`));
