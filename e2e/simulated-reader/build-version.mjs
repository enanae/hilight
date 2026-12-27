#!/usr/bin/env node
/**
 * Builds a version of HiLight for a test with simulated readers: any commit, with known faults put back in when asked.
 * The two versions of a test should come from the same commit, so that the faults are all that is different.
 *
 *   node e2e/simulated-reader/build-version.mjs --out <folder> [--commit <commit>] [--faults <name>,<name>]
 *   node e2e/simulated-reader/build-version.mjs --check [--commit <commit>]    only say which faults still fit that commit
 *
 * A fault is a patch, e2e/known-faults/<name>.patch, made with `git diff`. The commit is the one checked out when left
 * out; changes that are not committed are not built.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { viteBin } from '../lib/preview-server.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FAULTS = join(ROOT, 'e2e', 'known-faults');
/** The Korean and Japanese language packs, which are not in git: tools that fetch them when they are missing. */
const LANGUAGE_PACKS = { kiwi: 'kiwi-model.mjs', sudachi: 'sudachi-files.mjs' };

const run = (command, args, cwd = ROOT) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const patchOf = (fault) => join(FAULTS, `${fault}.patch`);
const allFaults = () => (existsSync(FAULTS) ? readdirSync(FAULTS).filter((name) => name.endsWith('.patch')).map((name) => basename(name, '.patch')) : []);

/** Hands `work` a copy of the commit's files, and removes it afterwards. */
function withCopyOf(commit, work) {
  const folder = join(mkdtempSync(join(tmpdir(), 'version-')), 'hilight');
  run('git', ['worktree', 'add', '--detach', folder, commit]);
  try {
    return work(folder);
  } finally {
    run('git', ['worktree', 'remove', '--force', folder]);
    rmSync(dirname(folder), { recursive: true, force: true });
  }
}

function putBack(fault, folder) {
  if (!existsSync(patchOf(fault))) throw new Error(`there is no fault "${fault}" in e2e/known-faults`);
  run('git', ['apply', patchOf(fault)], folder);
}

function check(commit) {
  return withCopyOf(commit, (folder) =>
    allFaults().map((fault) => {
      try {
        run('git', ['apply', '--check', patchOf(fault)], folder);
        return `fits          ${fault}`;
      } catch {
        return `does not fit  ${fault}`;
      }
    }),
  );
}

function build(commit, faults, out) {
  withCopyOf(commit, (folder) => {
    for (const fault of faults) putBack(fault, folder);
    symlinkSync(join(ROOT, 'node_modules'), join(folder, 'node_modules'));
    for (const [pack, tool] of Object.entries(LANGUAGE_PACKS)) {
      run(process.execPath, [join(ROOT, 'tools', tool)]);
      if (!existsSync(join(folder, 'public', pack))) symlinkSync(join(ROOT, 'public', pack), join(folder, 'public', pack));
    }
    run(process.execPath, [viteBin(), 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], folder);
  });
}

const { values } = parseArgs({
  options: { out: { type: 'string' }, commit: { type: 'string', default: 'HEAD' }, faults: { type: 'string', default: '' }, check: { type: 'boolean', default: false } },
});
if (values.check) console.log(check(values.commit).join('\n') || 'There are no faults in e2e/known-faults.');
else if (values.out) {
  build(values.commit, values.faults.split(',').filter(Boolean), resolve(values.out));
  console.log(`Built ${run('git', ['rev-parse', '--short', values.commit]).trim()} into ${resolve(values.out)}`);
} else throw new Error('--out or --check is needed; see the top of this file');
