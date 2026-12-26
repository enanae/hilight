/**
 * Runs the browser tests that your change is most likely to affect, before you open a pull request.
 *
 *   node tools/tests-for.mjs             run them: about five minutes, three at a time
 *   node tools/tests-for.mjs --list      only name them, the most telling first
 *   node tools/tests-for.mjs --minutes=20   more of them
 *   node tools/tests-for.mjs --since=<commit>   compare with another commit than where your branch left dev
 *   node tools/tests-for.mjs record <folder>    keep a new record, from node e2e/run.mjs --used-code=<folder> on this commit
 *
 * The record (e2e/used-code.json.gz) says which functions of the app each test ran. Changed tests are always run.
 * This finds most faults early, not all: every browser test still runs before a pull request is merged.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { affectedTests, changedPlaces, lineInNewer, mostTelling, packRecord } from '../e2e/lib/affected-tests.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const E2E = join(ROOT, 'e2e');
const RECORD = join(E2E, 'used-code.json.gz');
const JOBS = 3;
const MINUTES = 5;
/** For a test that is newer than the record. */
const USUAL_SECONDS = 9;

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
const diffOf = (...args) => changedPlaces(git('diff', '-U0', '--no-color', '--no-ext-diff', ...args));

/** The code of each test by its id: "fit:phoneFits" and the text of that function in e2e/fit.e2e.mjs. */
export function testsInCode() {
  const tests = new Map();
  for (const file of readdirSync(E2E).filter((name) => name.endsWith('.e2e.mjs'))) {
    const parts = readFileSync(join(E2E, file), 'utf8').split(/^export (?:async function |const )(?=\w+)/m);
    for (const part of parts.slice(1)) tests.set(`${file.replace('.e2e.mjs', '')}:${/^\w+/.exec(part)[0]}`, part);
  }
  return tests;
}

/** The changed places since `since` in the lines of the record's commit, so that an older record still fits. */
function placesInRecord(since, until, record) {
  const places = diffOf(since, ...until, '--', 'src');
  const files = [...new Set(places.map(({ file }) => file))];
  const moves = files.length > 0 ? diffOf(since, record.commit, '--', ...files) : [];
  return places.map((place) => {
    const from = lineInNewer(place.from, moves.filter(({ file }) => file === place.file));
    return { ...place, from };
  });
}

/** The tests to run for the change since `since`: those of changed test files, then the most telling others. */
export function choose(since, until, record, minutes) {
  const codeOf = testsInCode();
  const changedFiles = new Set(diffOf(since, ...until, '--', 'e2e').map(({ file }) => /^e2e\/(.*)\.e2e\.mjs$/.exec(file)?.[1]));
  const own = [...codeOf.keys()].filter((id) => changedFiles.has(id.split(':')[0]));
  const affected = affectedTests(placesInRecord(since, until, record), record, codeOf).filter(({ id }) => codeOf.has(id) && !own.includes(id));
  const secondsOf = (id) => record.seconds[id] ?? USUAL_SECONDS;
  return { own, affected, chosen: mostTelling(affected, secondsOf, minutes * 60 * JOBS), secondsOf };
}

/** The commit on dev whose app the tests ran: a commit of a branch is gone once its pull request is merged. */
function recordedCommit() {
  const onDev = git('merge-base', 'origin/dev', 'HEAD').trim();
  if (diffOf(onDev, '--', 'src').length > 0) throw new Error('Make the record from the app as it is on dev, with no changes in src.');
  return onDev;
}

function keepRecord(folder) {
  const tests = Object.fromEntries(readdirSync(folder).map((name) => {
    const { id, ...ran } = JSON.parse(readFileSync(join(folder, name), 'utf8'));
    return [id, ran];
  }));
  const record = packRecord(recordedCommit(), tests);
  writeFileSync(RECORD, gzipSync(JSON.stringify(record), { level: 9 }));
  console.log(`Kept what ${Object.keys(tests).length} tests ran.`);
}

export function readRecord() {
  const record = JSON.parse(gunzipSync(readFileSync(RECORD)));
  try {
    git('cat-file', '-e', `${record.commit}^{commit}`);
  } catch {
    // A copy of the repository with only the newest commits.
    git('fetch', '--quiet', '--depth=1', 'origin', record.commit);
  }
  return record;
}

function main(args) {
  if (args[0] === 'record') return keepRecord(args[1]);
  const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const record = readRecord();
  const since = option('since') ?? git('merge-base', 'origin/dev', 'HEAD').trim();
  const { own, affected, chosen, secondsOf } = choose(since, [], record, Number(option('minutes') ?? MINUTES));
  const tests = [...own, ...chosen];
  const minutes = Math.ceil(tests.reduce((sum, id) => sum + secondsOf(id), 0) / 60 / JOBS);
  console.log(`${tests.length} tests, about ${minutes} min: ${own.length} in test files you changed, and the ${chosen.length} most telling of ${affected.length} that run code you changed.`);
  if (args.includes('--list') || tests.length === 0) return console.log(tests.join('\n'));
  const { status } = spawnSync(process.execPath, [join(E2E, 'run.mjs'), `--jobs=${JOBS}`, '--repeat-failures', ...tests], { cwd: ROOT, stdio: 'inherit' });
  process.exitCode = status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
