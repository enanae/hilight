#!/usr/bin/env node
/**
 * End-to-end tests: the built app in headless Chrome, driven over the
 * DevTools protocol. Node 22 built-in modules only.
 *
 *   node e2e/run.mjs [--reuse] [--dist] [filter ...]
 *
 * --reuse   serve the last e2e build (e2e/.artifacts/build) without building
 * --dist    serve dist/ as it is, without building
 * filter    run only tests whose "file:name" contains one of the filters
 *
 * Exit codes: 0 all passed, 1 a test failed, 2 the setup failed,
 * 77 no Chrome was found (CI can treat it as skipped).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Connection } from './lib/cdp.mjs';
import { findChrome, launchChrome } from './lib/chrome.mjs';
import { Page } from './lib/page.mjs';
import { writeBooks } from './fixtures/books.mjs';
import { writeFormTables } from './fixtures/form-tables.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(E2E, '..');
const ARTIFACTS = join(E2E, '.artifacts');
const FAILURES = join(ARTIFACTS, 'failures');
// HILIGHT_BUILD_DIR lets several runs build side by side without overwriting each other's files.
const BUILD = process.env.HILIGHT_BUILD_DIR || join(ARTIFACTS, 'build');
const BASE = '/hilight/';
/** A test's time, unless its file's `timeouts` export gives it longer (a long-session test). */
const TEST_TIMEOUT_MS = 90_000;
const EXIT = { ok: 0, failed: 1, setup: 2, noChrome: 77 };
/** The app's languages (src/app/state.ts LANGUAGES): the block before page one is taken as shown in all of them unless a test asks for it. */
const ALL_LANGUAGES = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ko', 'ja', 'zh', 'ar', 'ru', 'hi', 'th', 'vi', 'tr', 'pl', 'nl', 'sv', 'nb', 'da', 'fi'];

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const filters = args.filter((a) => !a.startsWith('--'));

// ─── Cleanup, also on Ctrl-C ───────────────────────────────────────────

const cleanups = [];
/** Synchronous versions for process exit, when async work can no longer run. */
const lastResorts = [];
let cleaned = false;
let interrupted = false;
async function cleanup() {
  if (cleaned) return;
  cleaned = true;
  for (const step of cleanups.reverse()) await step().catch(() => {});
}
process.on('exit', () => {
  for (const step of lastResorts) {
    try {
      step();
    } catch {
      // Best effort.
    }
  }
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (interrupted) return;
    interrupted = true;
    console.log(`\n${signal}: stopping Chrome and the server.`);
    cleanup().finally(() => process.exit(130));
  });
}

// ─── Build and serve ───────────────────────────────────────────────────

function viteBin() {
  const bin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(bin)) throw new Error('node_modules/vite is missing: run npm install first.');
  return bin;
}

function build() {
  // Built into a folder of its own: dist/ may hold files someone put there, which a build would delete.
  const started = Date.now();
  // The Korean and Japanese language packs are not in git; each tool fetches its files only when they are missing.
  for (const tool of ['kiwi-model.mjs', 'sudachi-files.mjs']) {
    const fetched = spawnSync(process.execPath, [join(ROOT, 'tools', tool)], { cwd: ROOT, stdio: 'inherit' });
    if (fetched.status !== 0) throw new Error(`tools/${tool} failed: the language pack files are needed for the build`);
  }
  const result = spawnSync(process.execPath, [viteBin(), 'build', '--outDir', BUILD, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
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

/** vite preview on a fixed port; start() can be called again after stop(), on the same port. */
function previewServer(outDir, port) {
  let child = null;
  const url = `http://127.0.0.1:${port}${BASE}`;
  const server = {
    url,
    origin: `http://127.0.0.1:${port}`,
    get running() {
      return child !== null;
    },
    async start() {
      if (child) return;
      child = spawn(process.execPath, [viteBin(), 'preview', '--outDir', outDir, '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let output = '';
      child.stdout.on('data', (d) => (output += d));
      child.stderr.on('data', (d) => (output += d));
      const deadline = Date.now() + 20_000;
      for (;;) {
        if (child.exitCode !== null) throw new Error(`vite preview exited:\n${output}`);
        const ok = await fetch(url).then((r) => r.ok, () => false);
        if (ok) return;
        if (Date.now() > deadline) throw new Error(`vite preview did not answer at ${url}:\n${output}`);
        await sleep(100);
      }
    },
    async stop() {
      if (!child) return;
      const stopping = child;
      child = null;
      if (stopping.exitCode !== null) return;
      const exited = new Promise((r) => stopping.once('exit', r));
      stopping.kill('SIGTERM');
      const timer = setTimeout(() => stopping.kill('SIGKILL'), 3000);
      await exited;
      clearTimeout(timer);
    },
    kill() {
      if (child && child.exitCode === null) child.kill('SIGKILL');
    },
  };
  return server;
}

// ─── Tests ─────────────────────────────────────────────────────────────

/** Test files and their exported functions, in the order they are written in the file. */
async function loadTests() {
  const files = readdirSync(E2E).filter((f) => f.endsWith('.e2e.mjs')).sort();
  const tests = [];
  for (const file of files) {
    const path = join(E2E, file);
    const mod = await import(pathToFileURL(path).href);
    const source = readFileSync(path, 'utf8');
    const position = (name) => source.search(new RegExp(`export\\s+async\\s+function\\s+${name}\\b`));
    const names = Object.keys(mod)
      .filter((name) => typeof mod[name] === 'function' && position(name) >= 0)
      .sort((a, b) => position(a) - position(b));
    for (const name of names) {
      const id = `${basename(file, '.e2e.mjs')}:${name}`;
      if (filters.length > 0 && !filters.some((f) => id.includes(f))) continue;
      tests.push({ id, file, name, fn: mod[name], knownDefect: mod.knownDefects?.[name] ?? null, timeout: mod.timeouts?.[name] ?? TEST_TIMEOUT_MS });
    }
  }
  return tests;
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

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

async function main() {
  const chromePath = findChrome();
  if (!chromePath) {
    console.log(
      'No Chrome found, so the end-to-end tests were skipped.\n' +
        'Install Google Chrome or Chromium, or set CHROME_PATH to its executable.',
    );
    return EXIT.noChrome;
  }

  const runStarted = Date.now();
  rmSync(FAILURES, { recursive: true, force: true });
  mkdirSync(FAILURES, { recursive: true });

  const tests = await loadTests();
  if (tests.length === 0) {
    console.log(`No tests match ${filters.join(', ')}.`);
    return EXIT.failed;
  }

  let outDir = BUILD;
  if (flags.has('--dist')) outDir = join(ROOT, 'dist');
  else if (!flags.has('--reuse') || !existsSync(join(BUILD, 'index.html'))) build();
  if (!existsSync(join(outDir, 'index.html'))) throw new Error(`${outDir} has no index.html`);
  // The small table of word forms that pages made with formTables: 'small' get (not into dist/).
  if (!flags.has('--dist')) writeFormTables(join(outDir, 'e2e-forms'));

  const server = previewServer(outDir, await freePort());
  cleanups.push(() => server.stop());
  lastResorts.push(() => server.kill());
  await server.start();

  const work = mkdtempSync(join(tmpdir(), 'hilight-e2e-'));
  cleanups.push(async () => rmSync(work, { recursive: true, force: true }));
  lastResorts.push(() => rmSync(work, { recursive: true, force: true }));
  const books = writeBooks(join(work, 'books'));
  const fixtures = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));

  const chrome = await launchChrome(chromePath);
  cleanups.push(() => chrome.stop());
  lastResorts.push(() => chrome.kill());
  const connection = await Connection.open(chrome.url);
  cleanups.push(async () => connection.close());
  const version = await connection.send('Browser.getVersion');
  console.log(`${version.product}, serving ${outDir.replace(`${ROOT}/`, '')} at ${server.url}\n`);

  const results = [];
  const measurements = [];
  for (const test of tests) {
    if (interrupted) break;
    const pages = [];
    let dirCount = 0;
    const ctx = {
      appUrl: server.url,
      origin: server.origin,
      /** The folder the server serves, for a test that changes a file in it (and puts it back). */
      buildDir: outDir,
      books,
      fixtures,
      server,
      /** A new tab with fresh storage for the app's origin. */
      /** `formTables`: 'none' (public/forms/ answers 404; the default, or HILIGHT_E2E_FORMS), 'small' (e2e-forms/) or 'real'. */
      // firstVisit: the first-time tips (src/app/tips.ts) may show; otherwise the old first-visit hint is taken as seen, which turns them off, so that they take no room from the text.
      // newReaderDefaults: "Toolbar at the bottom" and "Go to the next word after marking" start on, as for a new reader (launch plan A5);
      // otherwise both start off, as the tests were written for.
      // gestures: the touch gestures a page starts with, unless a test stores its own: 'ring' (a tap changes the level), which
      // the tests written before the hold menu became the default (2026-12-01) assume; null, or newReaderDefaults, leaves the app's default.
      // sortFirst: the block before page one (src/app/sort-first.tsx, story SF4) may show; otherwise it is taken as shown in
      // every language, as the tests written before it (2026-12-05) assume.
      async newPage({ width = 375, height = 812, mobile = width < 600, formTables = process.env.HILIGHT_E2E_FORMS ?? 'none', firstVisit = false, newReaderDefaults = false, gestures = newReaderDefaults ? null : 'ring', sortFirst = false } = {}) {
        const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
        const page = new Page(connection, { targetId, sessionId, mobile, width, height, origin: server.origin, fixtures, formTables });
        pages.push(page);
        await page.init();
        // The tab's first page of the app starts with empty localStorage, as clearStorage below leaves it. A closed tab
        // of the test before can still flush a write after that clear (the reading place, on pagehide); the next test
        // then opened as a returning reader, with the "Where things moved" card over its page. A reload keeps the tab's
        // sessionStorage, so it keeps what the test stored.
        await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
          source: `try { if (sessionStorage.getItem('hilight-e2e-tab') === null) { localStorage.clear(); sessionStorage.setItem('hilight-e2e-tab', '1'); } } catch {}`,
        });
        if (!firstVisit) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-first-hint') === null) localStorage.setItem('hilight-first-hint', 'seen'); } catch {}`,
          });
        }
        if (!sortFirst) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-sort-first-shown') === null) localStorage.setItem('hilight-sort-first-shown', JSON.stringify(${JSON.stringify(ALL_LANGUAGES)})); } catch {}`,
          });
        }
        if (!newReaderDefaults) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { for (const key of ['hilight-word-mode-move-on']) if (localStorage.getItem(key) === null) localStorage.setItem(key, 'off'); } catch {}`,
          });
        }
        if (gestures) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-touch-gestures') === null) localStorage.setItem('hilight-touch-gestures', ${JSON.stringify(gestures)}); } catch {}`,
          });
        }
        await page.clearStorage();
        return page;
      },
      /** An empty folder for this test, deleted after the run. */
      tempDir(name = 'dir') {
        const dir = join(work, `${test.name}-${name}-${dirCount++}`);
        mkdirSync(dir, { recursive: true });
        return dir;
      },
      measure(name, value, unit = 'ms') {
        measurements.push({ test: test.id, name, value, unit });
      },
    };

    const started = Date.now();
    let error = null;
    try {
      await withTimeout(test.fn(ctx), test.timeout, test.id);
      const unexpected = pages.flatMap((p) => p.unexpectedRequests);
      if (unexpected.length > 0) throw new Error(`requests to the network that no fixture answers (failed):\n  ${unexpected.join('\n  ')}`);
      const refused = pages.flatMap((p) => p.cspViolations);
      if (refused.length > 0) throw new Error(`refused by the Content Security Policy:\n  ${refused.join('\n  ')}`);
    } catch (caught) {
      error = caught;
    }
    const ms = Date.now() - started;
    if (interrupted) break;

    if (error) {
      const stem = join(FAILURES, test.id.replace(/[^\w.-]+/g, '--'));
      for (const [i, page] of pages.entries()) {
        await withTimeout(page.screenshot(`${stem}${pages.length > 1 ? `-${i}` : ''}.png`), 5000, 'screenshot').catch(() => {});
      }
      const log = [
        `${test.id}\n`,
        error.stack ?? String(error),
        '\nConsole errors:',
        ...pages.flatMap((p) => p.errors),
        '\nExternal requests failed:',
        ...pages.flatMap((p) => p.unexpectedRequests),
        '\nRefused by the Content Security Policy:',
        ...pages.flatMap((p) => p.cspViolations),
      ].join('\n');
      writeFileSync(`${stem}.log`, log);
    }
    for (const page of pages) await page.close();
    // A test that stopped the server (offline) leaves it to be started again for the next.
    if (!server.running) await server.start();

    const status = error ? (test.knownDefect ? 'KNOWN' : 'FAIL') : test.knownDefect ? 'FIXED?' : 'PASS';
    results.push({ test, status, ms, error });
    console.log(`${status.padEnd(6)} ${test.id}  ${seconds(ms)}`);
    if (error && !test.knownDefect) console.log(`       ${String(error.message).split('\n').join('\n       ')}`);
    if (error && test.knownDefect) console.log(`       known app defect: ${test.knownDefect}\n       (${String(error.message).split('\n')[0]})`);
    if (!error && test.knownDefect) console.log(`       marked as a known defect but passed: "${test.knownDefect}". Remove the mark if it is fixed.`);
  }

  if (measurements.length > 0) {
    console.log('\nMeasurements:');
    for (const m of measurements) {
      const value = m.unit === 'ms' ? `${Math.round(m.value)} ms` : m.unit === 'MB' ? `${m.value.toFixed(1)} MB` : `${m.value} ${m.unit}`;
      console.log(`  ${m.name.padEnd(44)} ${value}`);
    }
  }

  const count = (s) => results.filter((r) => r.status === s).length;
  console.log(
    `\n${count('PASS')} passed, ${count('FAIL')} failed, ${count('KNOWN')} failing on a known app defect, ` +
      `${count('FIXED?')} marked as defects but passing; ${seconds(Date.now() - runStarted)} in all.`,
  );
  if (count('FAIL') + count('KNOWN') > 0) console.log(`Screenshots and logs of failures: ${FAILURES.replace(`${ROOT}/`, '')}/`);
  // A known defect is reported and does not fail the run; a test marked as a defect that passes does, so the mark is removed.
  return count('FAIL') + count('FIXED?') > 0 ? EXIT.failed : EXIT.ok;
}

let code;
try {
  code = await main();
} catch (error) {
  console.error(`\nSetup failed: ${error.stack ?? error}`);
  code = EXIT.setup;
}
await cleanup();
process.exit(interrupted ? 130 : code);
