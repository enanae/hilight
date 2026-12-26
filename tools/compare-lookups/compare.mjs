/**
 * Compares what looking words up gives before and after a change, in every language: the definitions, and the requests
 * made for them. For a change that only moves code, both must be the same (see README.md).
 *
 *   node tools/compare-lookups/compare.mjs [--base origin/dev] [--only de,fr] [--out <folder>]
 *
 * "Before" is the base commit, checked out in a folder of its own; "after" is the working folder as it is now.
 * Ends with exit code 1 when anything differs.
 */
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';

const run = promisify(execFile);
const HERE = 'tools/compare-lookups';
const RECORDED = [`${HERE}/recorded.json.gz`, 'tools/first-page-check/recorded/wiktionary.json.gz'];
/** Where tools/rolldown-tool.config.mjs writes the bundle. */
const BUNDLED = '/tmp/compare-lookups/lookups.mjs';
const SHOWN = 10;
const SHOWN_CHARS = 300;

const { values: options } = parseArgs({
  options: { base: { type: 'string', default: 'origin/dev' }, only: { type: 'string' }, out: { type: 'string' } },
});

const root = resolve(import.meta.dirname, '../..');
const work = mkdtempSync(join(tmpdir(), 'compare-lookups-'));
const out = resolve(options.out ?? join(work, 'answers'));
const listed = readdirSync(join(root, HERE, 'words')).map((file) => file.replace('.json', ''));
const languages = options.only?.split(',') ?? listed;

/** The base commit in a folder of its own, asked for the same words and given the same recorded answers. */
function checkOutBase() {
  const folder = join(work, 'before');
  execFileSync('git', ['worktree', 'add', '--detach', folder, options.base], { cwd: root, stdio: 'pipe' });
  symlinkSync(join(root, 'node_modules'), join(folder, 'node_modules'));
  // The base's own copy of the code that looks the words up, where it has one: it fits the base's files.
  if (!existsSync(join(folder, HERE, 'lookups.ts'))) cpSync(join(root, HERE), join(folder, HERE), { recursive: true });
  for (const recorded of RECORDED) cpSync(join(root, recorded), join(folder, recorded));
  return folder;
}

function bundle(folder, name) {
  execFileSync('npx', ['rolldown', '-c', 'tools/rolldown-tool.config.mjs'], { cwd: folder, stdio: 'pipe', env: { ...process.env, TOOL: 'compare-lookups/lookups' } });
  const path = join(work, `${name}.mjs`);
  cpSync(BUNDLED, path);
  return path;
}

async function answersOf({ name, folder, bundlePath }, language) {
  const path = join(out, name, `${language}.json`);
  await run('node', ['--import', join(root, HERE, 'browser-parts.mjs'), bundlePath, language, join(root, HERE, 'words', `${language}.json`), path], { cwd: folder });
  return JSON.parse(readFileSync(path, 'utf8'));
}

const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Every look-up of a language, side by side, with what differs. */
function differences(before, after) {
  const found = { lookups: 0, answers: [], requests: [], order: [] };
  for (const [word, situations] of Object.entries(before)) {
    for (const [situation, was] of Object.entries(situations)) {
      const is = after[word]?.[situation] ?? { answer: 'not looked up', requests: [] };
      const place = { word, situation, was, is };
      found.lookups++;
      if (!sameList(was.answer, is.answer)) found.answers.push(place);
      else if (!sameList([...was.requests].sort(), [...is.requests].sort())) found.requests.push(place);
      else if (!sameList(was.requests, is.requests)) found.order.push(place);
    }
  }
  return found;
}

/** The part of a text around the place where it stops being the same as the other. */
function partThatDiffers(text, other) {
  let at = 0;
  while (at < text.length && text[at] === other[at]) at++;
  return text.slice(Math.max(0, at - 80), at + SHOWN_CHARS);
}

function show(kind, places, valueOf) {
  if (places.length === 0) return;
  console.log(`\n  ${places.length} with ${kind}:`);
  for (const { word, situation, was, is } of places.slice(0, SHOWN)) {
    const [before, after] = [was, is].map((outcome) => JSON.stringify(valueOf(outcome)));
    console.log(`  - ${word}, ${situation}\n      before: ${partThatDiffers(before, after)}\n      after:  ${partThatDiffers(after, before)}`);
  }
}

async function inParallel(items, count, task) {
  const waiting = [...items];
  const worker = async () => {
    while (waiting.length > 0) await task(waiting.shift());
  };
  await Promise.all(Array.from({ length: count }, worker));
}

function report(results) {
  console.log('language  look-ups  other definitions  other requests  other order');
  for (const language of languages) {
    const { lookups, answers, requests, order } = results.get(language);
    console.log(`${language.padEnd(8)}  ${String(lookups).padStart(8)}  ${String(answers.length).padStart(17)}  ${String(requests.length).padStart(14)}  ${String(order.length).padStart(11)}`);
  }
  for (const language of languages) {
    const { answers, requests, order } = results.get(language);
    if (answers.length + requests.length + order.length === 0) continue;
    console.log(`\n${language}`);
    show('other definitions', answers, (outcome) => outcome.answer);
    show('other requests', requests, (outcome) => outcome.requests);
    show('the same requests in another order', order, (outcome) => outcome.requests);
  }
}

for (const name of ['before', 'after']) mkdirSync(join(out, name), { recursive: true });
const before = checkOutBase();
try {
  const versions = [
    { name: 'before', folder: before },
    { name: 'after', folder: root },
  ].map((version) => ({ ...version, bundlePath: bundle(version.folder, version.name) }));
  const results = new Map();
  await inParallel(languages, Math.max(1, Math.floor(availableParallelism() / 2)), async (language) => {
    const [was, is] = await Promise.all(versions.map((version) => answersOf(version, language)));
    results.set(language, differences(was, is));
  });
  report(results);
  const differ = [...results.values()].some(({ answers, requests, order }) => answers.length + requests.length + order.length > 0);
  console.log(differ ? `\nNot the same. All answers are in ${out}` : '\nThe same definitions and the same requests for every word.');
  process.exitCode = differ ? 1 : 0;
} finally {
  execFileSync('git', ['worktree', 'remove', '--force', before], { cwd: root, stdio: 'pipe' });
}
