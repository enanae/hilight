#!/usr/bin/env node
/**
 * End-to-end tests: the built app in headless Chrome, driven over the
 * DevTools protocol. Node 22 built-in modules only.
 *
 *   node e2e/run.mjs [--reuse] [--dist] [--jobs=N] [filter ...]
 *
 * --reuse   serve the last e2e build (e2e/.artifacts/build) without building, unless the app changed since
 * --dist    serve dist/ as it is, without building
 * --files=a.e2e.mjs,b.e2e.mjs  only these test files
 * --jobs=N  run the test files in N runs side by side, each with its own Chrome, server and copy of the build
 *           (the files are dealt out longest first; a file's tests stay together, in order)
 * --most-used  only the files that cover the actions readers use most (lib/most-used.mjs), as a pull request runs
 * --machine=2/6  only the second of six equal shares of the test files, for six machines that run at the same time
 * --results=<file>  also write each test's result and time there as JSON, for summarise-results.mjs
 * --repeat-failures  run each failed test once more at the end, to tell a test that keeps failing from one that gives
 *           different answers on the same code; the run fails either way. With --jobs, once the other runs are done,
 *           so that a test that only fails beside other runs passes here
 * --used-code=<folder>  also write which functions of the app each test runs, one file per test (lib/used-code.mjs)
 * --slow=N  slow the page's processor down N times, as on a slow phone or a busy machine; a test has N times as long
 * --times=N run each test N times. Together with --slow and --jobs this makes a test that fails now and then fail often
 * --help    print this
 * filter    run only tests whose "file:name" contains one of the filters
 *
 * Exit codes: 0 all passed, 1 a test failed, 2 the setup failed,
 * 77 no Chrome was found (CI can treat it as skipped).
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Connection } from './lib/cdp.mjs';
import { findChrome, launchChrome } from './lib/chrome.mjs';
import { dealFiles, expectedSeconds, parseMachine } from './lib/deal-files.mjs';
import { mostUsedFiles } from './lib/most-used.mjs';
import { Page } from './lib/page.mjs';
import { previewServer, viteBin } from './lib/preview-server.mjs';
import { noteUsedCode, sourceOf } from './lib/used-code.mjs';
import { writeBooks } from './fixtures/books.mjs';
import { writeFullBook } from './fixtures/full-book.mjs';
import { writeFormTables } from './fixtures/form-tables.mjs';

const E2E = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(E2E, '..');
const ARTIFACTS = join(E2E, '.artifacts');
const FAILURES = join(ARTIFACTS, 'failures');
// HILIGHT_BUILD_DIR lets several runs build side by side without overwriting each other's files.
const BUILD = process.env.HILIGHT_BUILD_DIR || join(ARTIFACTS, 'build');
/** A test's time, unless its file's `timeouts` export gives it longer (a long-session test). */
const TEST_TIMEOUT_MS = 90_000;
const EXIT = { ok: 0, failed: 1, setup: 2, noChrome: 77 };
/** The app's languages (src/app/state.ts LANGUAGES): the block before page one is taken as shown in all of them unless a test asks for it. */
const ALL_LANGUAGES = ['en', 'es', 'fr', 'de', 'it', 'pt', 'ko', 'ja', 'zh', 'ar', 'ru', 'hi', 'th', 'vi', 'tr', 'pl', 'nl', 'sv', 'nb', 'da', 'fi', 'id', 'uk'];

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--') && !a.includes('=')));
const KNOWN_FLAGS = ['--reuse', '--dist', '--most-used', '--repeat-failures', '--part', '--help'];
const KNOWN_OPTIONS = ['files', 'jobs', 'machine', 'results', 'again', 'slow', 'times', 'used-code'];
const unknown = args.filter((a) => a.startsWith('--') && !KNOWN_FLAGS.includes(a) && !KNOWN_OPTIONS.some((name) => a.startsWith(`--${name}=`)));
if (unknown.length > 0 || flags.has('--help')) {
  // Without this, a mistyped option was passed over and all the tests ran.
  if (unknown.length > 0) console.error(`Unknown option: ${unknown.join(', ')}\n`);
  const about = readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*\n([\s\S]*?)\n \*\//)[1];
  console.log(about.replace(/^ \* ?/gm, ''));
  process.exit(unknown.length > 0 ? 2 : 0);
}
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const filters = args.filter((a) => !a.startsWith('--'));
/** The number an option gives, or 1. */
const atLeastOne = (name) => Math.max(1, Number(option(name) ?? 1) || 1);
const JOBS = atLeastOne('jobs');
/** Only these test files (names as in e2e/, comma-separated). */
const ONLY_FILES = flags.has('--most-used') ? mostUsedFiles() : (option('files')?.split(',') ?? null);
/** The share of the test files this machine takes; null for all of them. */
const MACHINE = option('machine') ? parseMachine(option('machine')) : null;
const RESULTS_FILE = option('results');
const USED_CODE = option('used-code');
const SLOW = atLeastOne('slow');
const TIMES = atLeastOne('times');
/** More failures than this are one large fault, not tests that change their answer: running them again tells nothing. */
const MOST_REPEATED = 10;
/** One of the runs of a side-by-side run (--jobs): it leaves the failures folder to the run that started it. */
const PART = flags.has('--part');
/** Only these tests, by their whole id, once more: how a side-by-side run repeats its failures. */
const AGAIN = option('again')?.split(',') ?? null;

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

/** The newest change to a file the build is made from, in ms. */
function newestSource() {
  let newest = 0;
  const visit = (path) => {
    const stat = statSync(path);
    if (stat.isDirectory()) for (const name of readdirSync(path)) visit(join(path, name));
    else newest = Math.max(newest, stat.mtimeMs);
  };
  for (const path of ['src', 'public', 'index.html', 'vite.config.ts', 'package.json']) if (existsSync(join(ROOT, path))) visit(join(ROOT, path));
  return newest;
}

/** Whether --reuse can serve the last build: it exists and no source file changed after it was made. */
function lastBuildIsCurrent() {
  const index = join(BUILD, 'index.html');
  if (!existsSync(index)) return false;
  if (newestSource() <= statSync(index).mtimeMs) return true;
  console.log('--reuse: the app changed since the last build, so it is built again.');
  return false;
}

// ─── Tests ─────────────────────────────────────────────────────────────

/** Test files and their exported functions, in the order they are written in the file. */
async function loadTests() {
  const files = readdirSync(E2E)
    .filter((f) => f.endsWith('.e2e.mjs') && (!ONLY_FILES || ONLY_FILES.includes(f)))
    .sort();
  const tests = [];
  for (const file of files) {
    const path = join(E2E, file);
    const mod = await import(pathToFileURL(path).href);
    // `export const onlyWhenNamed = true`: a measuring run, not a test (drag-probe.e2e.mjs); run only when named in --files.
    if (mod.onlyWhenNamed === true && !ONLY_FILES) continue;
    const source = readFileSync(path, 'utf8');
    const position = (name) => source.search(new RegExp(`export\\s+async\\s+function\\s+${name}\\b`));
    const names = Object.keys(mod)
      .filter((name) => typeof mod[name] === 'function' && position(name) >= 0)
      .sort((a, b) => position(a) - position(b));
    for (const name of names) {
      const id = `${basename(file, '.e2e.mjs')}:${name}`;
      if (filters.length > 0 && !filters.some((f) => id.includes(f))) continue;
      if (AGAIN && !AGAIN.includes(id)) continue;
      tests.push({ id, file, name, fn: mod[name], knownDefect: mod.knownDefects?.[name] ?? null, timeout: (mod.timeouts?.[name] ?? TEST_TIMEOUT_MS) * SLOW });
    }
  }
  return tests;
}

/** How long each test file took when last timed on GitHub; summarise-results.mjs writes it. */
const FILE_TIMES = JSON.parse(readFileSync(join(E2E, 'file-times.json'), 'utf8'));
const lineCount = (file) => readFileSync(join(E2E, file), 'utf8').split('\n').length;
const secondsOf = (file) => expectedSeconds(file, FILE_TIMES, lineCount);

/**
 * The tests of this machine's share of the files. A file that runs alone keeps the whole machine busy, so it counts for
 * as many files as the machine otherwise has side by side.
 */
function testsForMachine(tests, { number, of }) {
  const files = [...new Set(tests.map((t) => t.file))];
  const share = dealFiles(files, of, (file) => secondsOf(file) * (runsAlone(file) ? JOBS : 1))[number - 1];
  console.log(`Machine ${number} of ${of}: ${share.files.length} test files, expected to take ${Math.round(share.seconds / 60)} minutes.`);
  return tests.filter((t) => share.files.includes(t.file));
}

class TestTimeout extends Error {}

/** What the browser had not answered when a test ran out of time, so that a test that hangs says where. */
function stillWaitingFor(connection, started) {
  const unanswered = connection.unanswered(started);
  return unanswered.length > 0 ? `\n  The browser had not answered:\n  ${unanswered.join('\n  ')}` : '';
}

function withTimeout(promise, ms, what) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new TestTimeout(`${what} timed out after ${ms / 1000} s`)), ms);
    }),
  ]);
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

const failed = ({ status }) => status === 'FAIL' || status === 'FIXED?';

/** Notes on each failed result whether the test fails again (`failedAgain`); `runAgain` gives the ids of those that pass this time. */
async function repeatFailures(results, runAgain) {
  const failures = results.filter(failed);
  if (failures.length === 0) return;
  if (failures.length > MOST_REPEATED) {
    for (const result of failures) result.failedAgain = true;
    console.log(`\n${failures.length} tests failed: too many to run each again, so all count as failing.`);
    return;
  }
  console.log('\nThe failed tests once more:');
  const passedNow = new Set(interrupted ? [] : await runAgain(failures));
  for (const result of failures) result.failedAgain = !passedNow.has(result.id);
}

const writeResults = (results) => writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 1));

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
  if (!PART) rmSync(FAILURES, { recursive: true, force: true });
  mkdirSync(FAILURES, { recursive: true });

  const allTests = await loadTests();
  const tests = MACHINE ? testsForMachine(allTests, MACHINE) : allTests;
  if (tests.length === 0) {
    console.log(`No tests match ${filters.join(', ')}.`);
    if (RESULTS_FILE) writeResults([]);
    return EXIT.failed;
  }
  if (JOBS > 1 && !PART) return runSideBySide(tests, runStarted);

  let outDir = BUILD;
  if (flags.has('--dist')) outDir = join(ROOT, 'dist');
  else if (!flags.has('--reuse') || !lastBuildIsCurrent()) build();
  if (!existsSync(join(outDir, 'index.html'))) throw new Error(`${outDir} has no index.html`);
  // The small table of word forms that pages made with formTables: 'small' get (not into dist/).
  if (!flags.has('--dist')) writeFormTables(join(outDir, 'e2e-forms'));

  if (USED_CODE) mkdirSync(USED_CODE, { recursive: true });
  const server = previewServer(outDir);
  cleanups.push(() => server.stop());
  lastResorts.push(() => server.kill());
  await server.start();

  const work = mkdtempSync(join(tmpdir(), 'hilight-e2e-'));
  cleanups.push(async () => rmSync(work, { recursive: true, force: true }));
  lastResorts.push(() => rmSync(work, { recursive: true, force: true }));
  // The files that tests write go to this run's own folder: a run beside it wrote the same long Korean book just as a test
  // here opened it, and HiLight was given half a file ("not a zip archive", 27 Dec 2026).
  process.env.TMPDIR = work;
  const books = { ...writeBooks(join(work, 'books')), ...writeFullBook(join(work, 'books')) };
  const fixtures = JSON.parse(readFileSync(join(E2E, 'fixtures', 'wiktionary.json'), 'utf8'));

  const chrome = await launchChrome(chromePath);
  cleanups.push(() => chrome.stop());
  lastResorts.push(() => chrome.kill());
  const connection = await Connection.open(chrome.url);
  cleanups.push(async () => connection.close());
  const version = await connection.send('Browser.getVersion');
  console.log(`${version.product}, serving ${outDir.replace(`${ROOT}/`, '')} at ${server.url}\n`);

  const measurements = [];
  const placeOf = USED_CODE ? sourceOf(outDir) : null;
  /** Runs one test and prints its result; null when the run was interrupted meanwhile. */
  async function runTest(test, { attempt = AGAIN ? 2 : 1 } = {}) {
    const pages = [];
    const usedCode = new Set();
    // Each test's tabs live in a browser context of their own, thrown away after it: a tab of the test before, closed,
    // could still write to the app's storage after the next test had cleared it (the reading place, saved as the page
    // hid), and that test then opened as a returning reader, at the old place, with the "What's new" card over the
    // bottom bar (full runs of 16 Dec 2026: the menu "did not open" in four tests).
    let browserContextId = null;
    let dirCount = 0;
    const ctx = {
      appUrl: server.url,
      origin: server.origin,
      /** This run's own Chrome, for lib/page-memory.mjs. */
      chromePid: chrome.pid,
      /** The folder the server serves, for a test that changes a file in it (and puts it back). */
      buildDir: outDir,
      books,
      fixtures,
      server,
      /** A new tab with fresh storage for the app's origin. */
      /** `formTables`: 'none' (public/forms/ answers 404; the default, or HILIGHT_E2E_FORMS), 'small' (e2e-forms/) or 'real'. */
      // firstVisit: the first-time tips (src/app/tips.ts) may show; otherwise the old first-visit hint is taken as seen, which turns them off, so that they take no room from the text.
      // newReaderDefaults: the page starts with a new reader's settings: the app's own gestures, "Toolbar at the bottom" and
      // "Go to the next word after marking" on (launch plan A5). The default; false gives the settings before them, with
      // 'ring' gestures (a tap changes the level, the default before the hold menu, 2026-12-01) and move-on off.
      // gestures: the touch gestures a page starts with, unless a test stores its own; null leaves the app's default.
      // moveOn: "Go to the next word" after a level, on as for readers from before 27 Dec 2026 (src/app/word-mode.ts), as
      // the tests written until then assume; false for a test of staying on the word. A first visit has the app's own
      // default, which stays.
      // sortFirst: a round of common words may be offered (src/app/common-words-offer.ts); otherwise it is taken as offered in
      // every language, as the tests written before it (2026-12-05) assume.
      // beginnerSlip: "Lots of underlined words?" after the first word looked up (src/app/beginner-slip.ts); it holds back the
      // messages after it, so it is taken as shown unless the test is about a first visit or asks for it.
      // clickMarks: a click on a word marks it, as for readers from before 25 Dec 2026 (src/app/level-ring.ts), as the tests
      // written until then assume; a first visit has the app's own default, a click that shows the definition.
      // titlePage: a book opened for the first time shows its title page (story SP5); off unless asked, as the tests
      // written before it (2026-12-07) assume. It comes with sortFirst unless set apart.
      // motion: the page moves as most phones do (motion-on.e2e.mjs); otherwise it starts with reduced motion, so that
      // a test reads every position once it is set.
      async newPage({ width = 375, height = 812, mobile = width < 600, formTables = process.env.HILIGHT_E2E_FORMS ?? 'none', firstVisit = false, newReaderDefaults = true, gestures = newReaderDefaults ? null : 'ring', moveOn = firstVisit ? null : newReaderDefaults, sortFirst = false, titlePage = sortFirst, beginnerSlip = firstVisit, clickMarks = !firstVisit, motion = false } = {}) {
        // A tab opened while another of the test's tabs is open shares its context (two tabs of one reader); once they
        // are all closed, the next tab starts a new one, as a test that opens tab after tab in a loop met the same
        // late write between its own tabs (word-panel-on-a-phone, full run of 16 Dec 2026, "What's new" over the bottom bar).
        if (browserContextId && pages.every((open) => open.closed)) {
          await connection.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
          browserContextId = null;
        }
        const freshContext = browserContextId === null;
        if (freshContext) browserContextId = (await connection.send('Target.createBrowserContext', { disposeOnDetach: true })).browserContextId;
        const { targetId } = await connection.send('Target.createTarget', { url: 'about:blank', browserContextId });
        const { sessionId } = await connection.send('Target.attachToTarget', { targetId, flatten: true });
        const page = new Page(connection, { targetId, sessionId, browserContextId, mobile, width, height, origin: server.origin, fixtures, formTables, motion });
        pages.push(page);
        await page.init();
        if (USED_CODE) await noteUsedCode(page, usedCode, placeOf);
        if (SLOW > 1) await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOW });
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
        if (!beginnerSlip) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-beginner-slip-shown') === null) localStorage.setItem('hilight-beginner-slip-shown', JSON.stringify(${JSON.stringify(ALL_LANGUAGES)})); } catch {}`,
          });
        }
        if (clickMarks) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-tap-changes-level') === null) localStorage.setItem('hilight-tap-changes-level', 'on'); } catch {}`,
          });
        }
        if (!titlePage) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-title-page') === null) localStorage.setItem('hilight-title-page', 'off'); } catch {}`,
          });
        }
        if (moveOn !== null) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-word-mode-move-on') === null) localStorage.setItem('hilight-word-mode-move-on', '${moveOn ? 'on' : 'off'}'); } catch {}`,
          });
        }
        if (gestures) {
          await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try { if (localStorage.getItem('hilight-touch-gestures') === null) localStorage.setItem('hilight-touch-gestures', ${JSON.stringify(gestures)}); } catch {}`,
          });
        }
        // A new context holds nothing yet. Clearing it all the same may be what lost a setting that a test stored right
        // after the page loaded (layout:phoneVerticalLowPanelOverTheFootMargin, 3 of 16 full runs up to 25 Dec 2026): the
        // browser can still pass a clearing on to the page after it has answered.
        if (!freshContext) await page.clearStorage();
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
      if (error instanceof TestTimeout) error.message += stillWaitingFor(connection, started);
    }
    const ms = Date.now() - started;
    if (interrupted) return null;

    if (error) {
      const stem = join(FAILURES, `${test.id.replace(/[^\w.-]+/g, '--')}${attempt > 1 ? `-attempt-${attempt}` : ''}`);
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
    if (USED_CODE) writeFileSync(join(USED_CODE, `${test.id.replace(':', '.')}.json`), JSON.stringify({ id: test.id, seconds: Math.round(ms / 1000), functions: [...usedCode] }));
    if (browserContextId) await connection.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
    // A test that stopped the server (offline) leaves it to be started again for the next.
    if (!server.running) await server.start();

    const status = error ? (test.knownDefect ? 'KNOWN' : 'FAIL') : test.knownDefect ? 'FIXED?' : 'PASS';
    console.log(`${status.padEnd(6)} ${test.id}  ${seconds(ms)}`);
    if (error && !test.knownDefect) console.log(`       ${String(error.message).split('\n').join('\n       ')}`);
    if (error && test.knownDefect) console.log(`       known app defect: ${test.knownDefect}\n       (${String(error.message).split('\n')[0]})`);
    if (!error && test.knownDefect) console.log(`       marked as a known defect but passed: "${test.knownDefect}". Remove the mark if it is fixed.`);
    // As summarise-results.mjs and tools/dev-gate.mjs read it.
    return { id: test.id, file: test.file, status, ms, message: error ? String(error.message) : null };
  }

  const results = [];
  for (const test of tests.flatMap((one) => Array(TIMES).fill(one))) {
    if (interrupted) break;
    const result = await runTest(test);
    if (result) results.push(result);
  }
  if (RESULTS_FILE) writeResults(results);
  if (flags.has('--repeat-failures')) {
    await repeatFailures(results, async (failures) => {
      const again = [];
      for (const { id } of failures) again.push(await runTest(tests.find((test) => test.id === id), { attempt: 2 }));
      return again.filter((result) => result && !failed(result)).map(({ id }) => id);
    });
    if (RESULTS_FILE) writeResults(results);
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

// ─── Side by side (--jobs) ─────────────────────────────────────────────

/** Copy a folder as hard links (in no time, with no space), copying for real the files `ownCopy` names. */
function linkTree(from, to, ownCopy) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) linkTree(source, target, ownCopy);
    else if (ownCopy(source)) copyFileSync(source, target);
    else linkSync(source, target);
  }
}

/**
 * Whether a test file asks to run alone (`export const runsAlone = true`): its tests time the app at a slowed
 * processor against fixed budgets, and beside other runs, which share the machine's processors, their times swung
 * past those budgets with no change to the app (full runs of 15 Dec 2026: the speed budget, Vocabulary's opening,
 * reopening a long book). Such files run one after another once the side-by-side runs are done.
 */
function runsAlone(file) {
  return /^export const runsAlone = true;/m.test(readFileSync(join(E2E, file), 'utf8'));
}

/**
 * Deal the test files out to JOBS runs of this script, longest first (lib/deal-files.mjs), and
 * run them at once. Each run gets its own Chrome, server and port, and its own copy of the build: a test may
 * change a file in the build (storage.e2e.mjs rewrites sw.js) or stop the server (offline), which would reach
 * the other runs' tests if they shared them. The copy links the files, apart from the few a test writes.
 */
async function runSideBySide(tests, runStarted) {
  if (flags.has('--dist')) throw new Error('--jobs works on the e2e build; leave out --dist');
  if (!flags.has('--reuse') || !lastBuildIsCurrent()) build();
  writeFormTables(join(BUILD, 'e2e-forms'));
  const all = [...new Set(tests.map((t) => t.file))];
  const alone = all.filter(runsAlone);
  const files = all.filter((file) => !alone.includes(file));
  const shares = dealFiles(files, Math.min(JOBS, files.length), secondsOf);
  const afterwards = alone.length === 0 ? '' : `, then ${alone.length === 1 ? '1 timing file' : `${alone.length} timing files`} alone`;
  console.log(`${tests.length} tests in ${all.length} files, in ${shares.length} runs side by side${afterwards}.\n`);

  const resultsFolder = mkdtempSync(join(tmpdir(), 'hilight-e2e-results-'));
  cleanups.push(async () => rmSync(resultsFolder, { recursive: true, force: true }));
  const startRun = ({ files: shareFiles, again = null }, i) => {
    const resultsFile = join(resultsFolder, `${i + 1}.json`);
    // Named after the build, so that two runs with builds of their own do not remove each other's copies.
    const dir = `${BUILD}-${i + 1}`;
    rmSync(dir, { recursive: true, force: true });
    // Files a test or the run writes (sw.js, index.html, e2e-forms/) get copies of their own, so a write does not reach
    // the other copies. A hard link is the same file: safe-start's broken index.html stopped the app starting in the
    // other runs' tests while it was in place (full run of 16 Dec 2026: two quick-mark tests never saw the start screen).
    linkTree(BUILD, dir, (path) => /^(sw\.js|index\.html|e2e-forms)$/.test(relative(BUILD, path).split(sep)[0]));
    cleanups.push(async () => rmSync(dir, { recursive: true, force: true }));
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--reuse', '--part', `--results=${resultsFile}`, `--files=${shareFiles.join(',')}`, ...(again ? [`--again=${again.join(',')}`] : []), `--slow=${SLOW}`, `--times=${again ? 1 : TIMES}`, ...(USED_CODE ? [`--used-code=${USED_CODE}`] : []), ...filters], {
      cwd: ROOT,
      env: { ...process.env, HILIGHT_BUILD_DIR: dir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    lastResorts.push(() => child.exitCode === null && child.kill('SIGKILL'));
    const summary = { passed: 0, failed: 0, known: 0, fixed: 0 };
    let rest = '';
    const onData = (data) => {
      rest += data;
      const lines = rest.split('\n');
      rest = lines.pop();
      for (const line of lines) {
        const totals = line.match(/^(\d+) passed, (\d+) failed, (\d+) failing on a known app defect, (\d+) marked/);
        if (totals) [summary.passed, summary.failed, summary.known, summary.fixed] = totals.slice(1).map(Number);
        // Each run's own header, summary and pointer to the failures folder are left out: the totals come at the end.
        else if (!/^(Chrome|HeadlessChrome|Built the app|Screenshots and logs of failures)/.test(line) && line.trim() !== '') console.log(line);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    return new Promise((done) => child.on('exit', (code) => done({ code, summary, results: existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, 'utf8')) : [] })));
  };
  const runs = await Promise.all(shares.map(startRun));
  if (alone.length > 0) runs.push(await startRun({ files: alone }, shares.length));
  const broken = runs.find((r) => r.code !== EXIT.ok && r.code !== EXIT.failed);
  const results = runs.flatMap((r) => r.results);
  // A run that broke off has no results of its own. Without a file, the report says that this machine's tests did not all run.
  if (RESULTS_FILE && !broken) writeResults(results);
  if (flags.has('--repeat-failures') && !broken) {
    await repeatFailures(results, async (failures) => {
      const files = [...new Set(failures.map(({ file }) => file))];
      const again = await startRun({ files, again: failures.map(({ id }) => id) }, runs.length);
      return again.results.filter((result) => !failed(result)).map(({ id }) => id);
    });
    if (RESULTS_FILE) writeResults(results);
  }
  const sum = (key) => runs.reduce((n, r) => n + r.summary[key], 0);
  console.log(
    `\n${sum('passed')} passed, ${sum('failed')} failed, ${sum('known')} failing on a known app defect, ` +
      `${sum('fixed')} marked as defects but passing; ${seconds(Date.now() - runStarted)} in all (${shares.length} runs side by side).`,
  );
  if (sum('failed') + sum('known') > 0) console.log(`Screenshots and logs of failures: ${FAILURES.replace(`${ROOT}/`, '')}/`);
  if (broken) return broken.code;
  return runs.some((r) => r.code === EXIT.failed) ? EXIT.failed : EXIT.ok;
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
