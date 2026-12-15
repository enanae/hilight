#!/usr/bin/env node
/**
 * Keep the project's library of current screenshots: one picture of each screen, per size and colour scheme, with the
 * commit it was taken at. Takes only the screens named, with e2e/screens.mjs, and replaces their old pictures; every
 * other picture in the library stays as it is.
 *
 *   node tools/screen-library.mjs --only <scene or state,...> [--themes light,sepia,dark] [--sizes phone,desktop]
 *                                 [--by "<thread title>"] [--library <dir>] [--reuse]
 *   node tools/screen-library.mjs --all [...]            every screen (to start the library, or after a change to the whole app)
 *   node tools/screen-library.mjs --from <screens dir>   take the pictures of an earlier screens.mjs run (with its results.json)
 *   node tools/screen-library.mjs --list                 what the library holds, oldest first
 *
 * --only     scenes or states as e2e/screens.mjs --only takes them: "vocab", "panel-here", "20-settings"…
 * --themes   the colour schemes to take; the default is all three
 * --library  the default is $HILIGHT_SCREEN_LIBRARY, else /mnt/project-files/current-screens
 * --by       the thread (or person) taking them, written in the index
 *
 * The library holds <scheme>/phone/ and <scheme>/laptop/, INDEX.md (what each picture shows, when, at which commit)
 * and index.json (the same for this tool); failed/ holds what the page showed when a scene gave up.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG } from '../e2e/screens-catalog.mjs';
import { THEMES, entriesFromRun, entryFolder, mergeEntries, renderIndex } from './screen-library-index.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_LIBRARY = process.env.HILIGHT_SCREEN_LIBRARY || '/mnt/project-files/current-screens';

function parseArgs(argv) {
  const options = { only: null, all: false, themes: THEMES, sizes: null, by: '', library: DEFAULT_LIBRARY, reuse: false, from: null, list: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--only') options.only = value();
    else if (arg === '--all') options.all = true;
    else if (arg === '--themes') options.themes = value().split(',');
    else if (arg === '--sizes') options.sizes = value();
    else if (arg === '--by') options.by = value();
    else if (arg === '--library') options.library = resolve(value());
    else if (arg === '--reuse') options.reuse = true;
    else if (arg === '--from') options.from = resolve(value());
    else if (arg === '--list') options.list = true;
    else throw new Error(`unknown argument ${arg}`);
  }
  for (const theme of options.themes) if (!THEMES.includes(theme)) throw new Error(`--themes: ${THEMES.join(', ')}`);
  if (!options.list && !options.from && !options.only && !options.all) throw new Error('Name the screens with --only, or take them all with --all.');
  return options;
}

const git = (...args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });

const APP_FILES = ['src', 'index.html', 'public', 'package.json', 'package-lock.json', 'vite.config.ts'];

/**
 * Where the pictures come from: the commit, whether it is on main, and whether the app had changes not committed.
 * A branch whose app is the same as at the commit it left main from (it changed only tests, tools or notes) counts as
 * that commit of main.
 */
function stamp(by) {
  // A fresh clone may not have main's latest commits: fetch them, so a commit on main is not called a branch.
  git('fetch', '--quiet', 'origin', '+main:refs/remotes/origin/main');
  const short = (ref) => git('rev-parse', '--short', ref).stdout.trim();
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();
  const changed = git('status', '--porcelain', '--', ...APP_FILES).stdout.trim() !== '';
  const base = git('merge-base', 'HEAD', 'origin/main').stdout.trim();
  const sameAppAsBase = base !== '' && git('diff', '--quiet', base, 'HEAD', '--', ...APP_FILES).status === 0;
  const commit = sameAppAsBase ? short(base) : short('HEAD');
  return { commit: changed ? `${commit}+uncommitted` : commit, onMain: sameAppAsBase && !changed, branch, shotAt: new Date().toISOString(), by };
}

function readLibrary(library) {
  const path = join(library, 'index.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).entries : [];
}

/** Take the screens with screens.mjs, one run per colour scheme. Returns the folders of the runs. */
function shoot(options, work) {
  const runs = [];
  options.themes.forEach((theme, i) => {
    const out = join(work, theme);
    const args = ['e2e/screens.mjs', '--out', out, '--theme', theme];
    if (options.only) args.push('--only', options.only);
    if (options.sizes) args.push('--sizes', options.sizes);
    if (options.reuse || i > 0) args.push('--reuse');
    console.log(`\nTaking the ${theme} screens…`);
    const run = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
    if (run.status !== 0) throw new Error(`screens.mjs stopped with code ${run.status} in ${theme}`);
    runs.push(out);
  });
  return runs;
}

/**
 * Keep what the page showed when a scene gave up (screens.mjs failed-<size>-<scene>.png) in the library's failed/
 * folder, named by scheme, so whoever repairs the scene can see why. A run of every screen starts the folder afresh.
 */
function keepFailures(library, run, theme, all) {
  const folder = join(library, 'failed');
  if (all) rmSync(join(folder), { recursive: true, force: true });
  for (const file of readdirSync(run).filter((f) => f.startsWith('failed-') && f.endsWith('.png'))) {
    mkdirSync(folder, { recursive: true });
    copyFileSync(join(run, file), join(folder, `${theme}-${file}`));
  }
}

/** Put a run's pictures in the library and bring its index up to date. Reads the index again right before writing. */
function store(library, runs, by, all = false) {
  const from = stamp(by);
  const incoming = [];
  for (const [i, run] of runs.entries()) {
    const result = JSON.parse(readFileSync(join(run, 'results.json'), 'utf8'));
    keepFailures(library, run, result.theme, all && i === 0);
    for (const entry of entriesFromRun(result, from)) {
      for (const file of entry.files) {
        mkdirSync(join(library, entryFolder(entry)), { recursive: true });
        copyFileSync(join(run, entry.size, file), join(library, entryFolder(entry), file));
      }
      incoming.push(entry);
    }
  }
  const { entries, remove } = mergeEntries(readLibrary(library), incoming);
  for (const file of remove) rmSync(join(library, file), { force: true });
  writeFileSync(join(library, 'index.json'), JSON.stringify({ entries }, null, 1));
  writeFileSync(join(library, 'INDEX.md'), renderIndex(entries, CATALOG));
  const taken = incoming.filter((e) => e.files.length).length;
  const failed = incoming.filter((e) => !e.files.length);
  console.log(`\n${taken} screens replaced in ${library} at ${from.commit}${from.onMain ? '' : ` (${from.branch}, not on main)`}.`);
  for (const e of failed) console.log(`  could not take ${e.theme}/${e.size}/${e.key}: ${e.failed}`);
  if (failed.length) console.log(`What the page showed when a scene gave up: ${join(library, 'failed')}`);
}

function list(library) {
  const entries = readLibrary(library).filter((e) => e.files.length);
  entries.sort((a, b) => a.shotAt.localeCompare(b.shotAt));
  for (const e of entries) console.log(`${e.shotAt.slice(0, 16)}  ${e.commit.padEnd(18)} ${entryFolder(e).padEnd(13)} ${e.key}${e.failed ? `  (last try failed)` : ''}`);
  console.log(`${entries.length} screens in ${library}`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.list) return list(options.library);
  mkdirSync(options.library, { recursive: true });
  if (options.from) return store(options.library, [options.from], options.by);
  const work = mkdtempSync(join(tmpdir(), 'hilight-library-'));
  try {
    store(options.library, shoot(options, work), options.by, options.all);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(`\nFailed: ${error.message}`);
  process.exit(2);
}
