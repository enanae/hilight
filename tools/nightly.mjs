#!/usr/bin/env node
/**
 * The nightly test run: the long checks that are too slow to run for every pull request.
 *
 *   1. npm ci, so the run uses exactly the locked packages.
 *   2. The full browser suite, three runs side by side (npm run e2e -- --jobs=3). It includes the
 *      press sweep, the rough-edges check and the timing tests (lookups, responsiveness).
 *   3. The rough-edges check again in screenshot mode (light, sepia and dark), for a look by eye.
 *   4. The full-size book scan in screenshot mode: a well-used reader with a 17-chapter book, every place at laptop
 *      sizes from 1024 to 1920 px in light, sepia and dark, photographed at its top and scrolled
 *      (e2e/full-reader-laptop-scan.e2e.mjs). Its checks, and the phone-size ones, also run in step 2 with the rest of the suite.
 *   5. The surprise probe (e2e/surprise-probe.e2e.mjs): the frequent reader tasks on that book, phone and laptop, counted
 *      for the seven kinds of surprise (a button moving under the finger, a lost place, a pause...). Its report goes
 *      into surprise/; it is a measure, not a test, so it fails nothing.
 *
 * It then writes a report into <results>/<date>/: report.md for people, report.json for the next
 * night, the logs, the failure screenshots and the rough-edges shots. A failing test is called
 * new when it passed (or did not exist) in the last report, and still failing when it failed then
 * too. For each new failure the report lists the pull requests merged since the last report that
 * changed that test's file (likely) or the app's source (possible).
 *
 * Run it from a checkout of the commit to test (the nightly task uses a worktree of origin/main):
 *
 *   node tools/nightly.mjs [--results=<folder>] [--jobs=N]
 *
 * --results  where reports go; default: a folder hilight-nightly-results beside the checkout
 * --jobs     runs side by side for the browser suite; default 3
 *
 * Exit codes: 0 nothing new failed, 1 something new failed, 2 the run itself broke.
 */
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const option = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const RESULTS = resolve(option('results', join(ROOT, '..', 'hilight-nightly-results')));
const JOBS = Number(option('jobs', '3'));
const EXIT = { ok: 0, newFailures: 1, broken: 2 };

// ─── Running a step ───────────────────────────────────────────────────

/** Run a command in the checkout, echo its output and keep a copy in `logFile`. Resolves to its exit code. */
function runLogged(command, args, logFile, env = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  return new Promise((done) => {
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    const keep = (data) => {
      process.stdout.write(data);
      log += data;
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('exit', (code) => {
      writeFileSync(logFile, log);
      done(code ?? EXIT.broken);
    });
  });
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

// ─── Reading the browser suite's output ───────────────────────────────

/** How many lines of a failure's message the report keeps (a press-sweep failure lists each button that moved). */
const MESSAGE_LINES = 6;

/** Each test's result line ("FAIL   lookups:fetchAhead…  4.2 s") and, for a failure, the indented message lines below it. */
function parseResults(log) {
  const lines = log.split('\n');
  const results = [];
  lines.forEach((line, i) => {
    const match = line.match(/^(PASS|FAIL|KNOWN|FIXED\?)\s+(\S+)/);
    if (!match) return;
    results.push({ status: match[1], id: match[2], message: messageBelow(lines, i + 1) });
  });
  return results;
}

function messageBelow(lines, start) {
  const message = [];
  for (let i = start; i < lines.length && /^\s{7}\S/.test(lines[i]) && message.length < MESSAGE_LINES; i++) message.push(lines[i].trim());
  return message.join(' / ');
}

/** The "Measurements:" block at the end of a run (timings, memory), as name and value. */
function parseMeasurements(log) {
  const block = log.split('\nMeasurements:\n')[1];
  if (!block) return [];
  return block
    .split('\n')
    .map((line) => line.match(/^ {2}(\S.*?)\s{2,}(\S.*)$/))
    .filter(Boolean)
    .map(([, name, value]) => ({ name, value }));
}

// ─── Comparing with the last night ────────────────────────────────────

function lastReport() {
  const file = join(RESULTS, 'last.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

/** The pull requests merged into this commit since `since` (or in the last day): number, title and files changed. */
function mergedPullRequests(since) {
  const range = since ? [`${since}..HEAD`] : ['--since=26.hours', 'HEAD'];
  const commits = git('log', '--first-parent', '--format=%H%x09%s', ...range).split('\n').filter(Boolean);
  return commits.flatMap((entry) => {
    const [hash, subject] = entry.split('\t');
    const number = subject.match(/^Merge pull request #(\d+)/)?.[1] ?? subject.match(/\(#(\d+)\)$/)?.[1];
    if (!number) return [];
    const title = subject.startsWith('Merge pull request') ? git('log', '-1', '--format=%b', hash).split('\n')[0] : subject.replace(/\s*\(#\d+\)$/, '');
    const files = git('diff', '--name-only', `${hash}^1`, hash).split('\n').filter(Boolean);
    return [{ number: Number(number), title, files }];
  });
}

/** A pull request that changed more test files than this rewrote tests in bulk, which says little about any one failure. */
const SWEEPING_TEST_FILES = 15;
/** Suspects listed per failure, newest first. */
const MOST_SUSPECTS = 3;

const testFilesChanged = (pr) => pr.files.filter((f) => f.endsWith('.e2e.mjs')).length;

/**
 * The pull requests that most likely broke a test, newest first: those that changed its file (leaving out sweeping
 * changes to many test files), else those that changed the app.
 */
function suspectsFor(testId, pullRequests) {
  const testFile = `e2e/${testId.split(':')[0]}.e2e.mjs`;
  const changedTest = pullRequests.filter((pr) => pr.files.includes(testFile) && testFilesChanged(pr) <= SWEEPING_TEST_FILES);
  if (changedTest.length > 0) return { how: 'changed this test', pullRequests: changedTest.slice(0, MOST_SUSPECTS) };
  const changedApp = pullRequests.filter((pr) => pr.files.some((f) => /^(src|public|index\.html)/.test(f)));
  return { how: 'changed the app', pullRequests: changedApp.slice(0, MOST_SUSPECTS) };
}

function classify(results, previous, pullRequests) {
  const failedBefore = new Set((previous?.results ?? []).filter((r) => r.status === 'FAIL').map((r) => r.id));
  const failures = results.filter((r) => r.status === 'FAIL');
  return {
    newFailures: failures.filter((r) => !failedBefore.has(r.id)).map((r) => ({ ...r, suspects: suspectsFor(r.id, pullRequests) })),
    stillFailing: failures.filter((r) => failedBefore.has(r.id)),
    knownDefects: results.filter((r) => r.status === 'KNOWN'),
    fixedButMarked: results.filter((r) => r.status === 'FIXED?'),
  };
}

// ─── Writing the report ───────────────────────────────────────────────

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const prList = (prs) => (prs.length === 0 ? 'none found' : prs.map((pr) => `#${pr.number} ${pr.title}`).join('; '));

function markdownReport(report) {
  const { commit, started, minutes, steps, counts, sorted, pullRequests, measurements, surprise } = report;
  const lines = [
    `# Nightly test run ${started.slice(0, 10)}`,
    '',
    `Commit ${commit.slice(0, 7)}, ${minutes} minutes. ${counts.PASS} passed, ${counts.FAIL} failed, ${plural(counts.KNOWN, 'known defect')}.`,
    `Pull requests since the last run (${pullRequests.length}): ${prList(pullRequests)}.`,
    '',
    '## Steps',
    ...steps.map((s) => `- ${s.name}: ${s.code === 0 ? 'passed' : `exit code ${s.code}`} (log: ${s.log})`),
    '',
    '## New failures',
    ...(sorted.newFailures.length === 0
      ? ['None.']
      : sorted.newFailures.map((f) => `- ${f.id}: ${f.message}\n  Suspects (${f.suspects.how}): ${prList(f.suspects.pullRequests)}`)),
    '',
    '## Failing since an earlier night',
    ...(sorted.stillFailing.length === 0 ? ['None.'] : sorted.stillFailing.map((f) => `- ${f.id}: ${f.message}`)),
    '',
    '## Known defects (marked in the tests, not counted as failures)',
    ...(sorted.knownDefects.length === 0 ? ['None.'] : sorted.knownDefects.map((f) => `- ${f.id}`)),
  ];
  if (sorted.fixedButMarked.length > 0) {
    lines.push('', '## Marked as defects but passing (remove the mark)', ...sorted.fixedButMarked.map((f) => `- ${f.id}`));
  }
  if (measurements.length > 0) lines.push('', '## Measurements', ...measurements.map((m) => `- ${m.name}: ${m.value}`));
  if (surprise) {
    const missed = (size) => Object.entries(size).filter(([key, n]) => key !== 'tasks' && key !== 'broken' && n > 0).map(([key, n]) => `${key} ${n}`).join(', ') || 'none';
    lines.push('', '## Surprise probe (tasks missing a target; details in surprise/report.md)', ...Object.entries(surprise).map(([size, s]) => `- ${size}: ${missed(s)} (${s.tasks} tasks)`));
  }
  return `${lines.join('\n')}\n`;
}

// ─── The run ──────────────────────────────────────────────────────────

async function main() {
  const startedAt = new Date();
  const out = join(RESULTS, startedAt.toISOString().slice(0, 10));
  mkdirSync(join(out, 'edge-shots'), { recursive: true });
  mkdirSync(join(out, 'full-book-shots'), { recursive: true });
  mkdirSync(join(out, 'surprise'), { recursive: true });

  const steps = [];
  const step = async (name, log, command, args, env) => {
    const code = await runLogged(command, args, join(out, log), env);
    steps.push({ name, code, log });
    return code;
  };

  if ((await step('Install packages', 'npm-ci.log', 'npm', ['ci'])) !== 0) throw new Error('npm ci failed: see npm-ci.log');
  const suiteCode = await step('Full browser suite', 'e2e.log', 'node', ['e2e/run.mjs', `--jobs=${JOBS}`]);
  // 0 passed, 1 a test failed; anything else (no Chrome, a broken build) means there are no results to compare.
  if (suiteCode !== 0 && suiteCode !== 1) throw new Error(`the browser suite did not run (exit code ${suiteCode}): see e2e.log`);
  copyFailures(out, 'failures');
  await step('Rough edges with screenshots', 'edges.log', 'node', ['e2e/run.mjs', '--reuse', '--files=rough-edges.e2e.mjs'], {
    HILIGHT_EDGE_SHOTS: join(out, 'edge-shots'),
  });

  await step('Full-size book laptop scan with screenshots', 'full-book.log', 'node', ['e2e/run.mjs', '--reuse', '--files=full-reader-laptop-scan.e2e.mjs', 'laptopScan'], {
    HILIGHT_FULL_SHOTS: join(out, 'full-book-shots'),
  });

  await step('Surprise probe', 'surprise.log', 'node', ['e2e/run.mjs', '--reuse', '--jobs=2', '--files=surprise-probe.e2e.mjs'], {
    SURPRISE_OUT: join(out, 'surprise'),
  });

  const suiteLog = readFileSync(join(out, 'e2e.log'), 'utf8');
  const results = parseResults(suiteLog);
  const screenshotFailures = ['edges.log', 'full-book.log'].flatMap((log) => parseResults(readFileSync(join(out, log), 'utf8')).filter((r) => r.status === 'FAIL'));
  const allResults = [...results, ...screenshotFailures.map((r) => ({ ...r, id: `${r.id} (screenshot mode)` }))];

  const previous = lastReport();
  const pullRequests = mergedPullRequests(previous?.commit);
  const counts = Object.fromEntries(['PASS', 'FAIL', 'KNOWN', 'FIXED?'].map((s) => [s, allResults.filter((r) => r.status === s).length]));
  const report = {
    commit: git('rev-parse', 'HEAD'),
    started: startedAt.toISOString(),
    minutes: Math.round((Date.now() - startedAt) / 60_000),
    steps,
    counts,
    results: allResults,
    sorted: classify(allResults, previous, pullRequests),
    pullRequests: pullRequests.map(({ number, title }) => ({ number, title })),
    measurements: parseMeasurements(suiteLog),
    surprise: existsSync(join(out, 'surprise', 'summary.json')) ? JSON.parse(readFileSync(join(out, 'surprise', 'summary.json'), 'utf8')) : null,
  };
  report.sorted.newFailures.forEach((f) => {
    f.suspects.pullRequests = f.suspects.pullRequests.map(({ number, title }) => ({ number, title }));
  });

  writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(out, 'report.md'), markdownReport(report));
  writeFileSync(join(RESULTS, 'last.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\nReport: ${join(out, 'report.md')}`);
  return report.sorted.newFailures.length > 0 ? EXIT.newFailures : EXIT.ok;
}

/** The suite's failure screenshots and logs, kept with the report (the next run clears e2e/.artifacts). */
function copyFailures(out, name) {
  const failures = join(ROOT, 'e2e', '.artifacts', 'failures');
  if (existsSync(failures)) cpSync(failures, join(out, name), { recursive: true });
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(`\nThe nightly run broke: ${error.stack ?? error}`);
  process.exitCode = EXIT.broken;
}
