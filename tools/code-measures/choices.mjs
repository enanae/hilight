#!/usr/bin/env node
/**
 * Says how much complexity your branch adds to the app or takes out, file by file (docs/code-measures.md).
 *
 *   node tools/code-measures/choices.mjs
 *
 * Complexity is counted as choices: the places where the code can go two ways. The code as it lies here, committed or
 * not, is compared with the commit where the branch left dev.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CHOICES = new Set(['IfStatement', 'ConditionalExpression', 'LogicalExpression', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'CatchClause']);

/** The default case of a switch is where the code goes when it makes none of the choices. */
const isChoice = (node) => CHOICES.has(node.type) || (node.type === 'SwitchCase' && node.test !== null);

const choicesUnder = (value) => {
  if (!value || typeof value !== 'object') return 0;
  return Object.values(value).reduce((sum, child) => sum + choicesUnder(child), isChoice(value) ? 1 : 0);
};

/** How many choices the code in `text` makes: if, ?:, loops, case, catch, &&, || and ??. */
export function choicesIn(file, text) {
  const plugins = file.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'];
  return choicesUnder(parse(text, { sourceType: 'module', plugins }).program);
}

/** The lines to print for the changed files, each { file, before, after }: the largest change first, then the sum. */
export function report(files) {
  const signed = (count) => (count > 0 ? `+${count}` : String(count));
  const changed = files.map((one) => ({ ...one, change: one.after - one.before })).filter(({ change }) => change !== 0);
  const lines = changed.toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change)).map(({ file, before, after, change }) => `${signed(change).padStart(5)}  ${file} (${before} to ${after})`);
  const sum = changed.reduce((total, { change }) => total + change, 0);
  return [...lines, `Choices in the app's code, compared with dev: ${signed(sum)}`];
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const isAppCode = (file) => /\.tsx?$/u.test(file) && !file.endsWith('.d.ts');

function changedFiles() {
  const start = git('merge-base', 'HEAD', 'origin/dev');
  const old = new Set(git('ls-tree', '-r', '--name-only', start, 'src').split('\n'));
  const changed = git('diff', '--name-only', '--no-renames', start, '--', 'src').split('\n');
  const notAdded = git('ls-files', '--others', '--exclude-standard', 'src').split('\n');
  return [...new Set([...changed, ...notAdded])].filter(isAppCode).map((file) => {
    const path = join(ROOT, file);
    return {
      file,
      before: old.has(file) ? choicesIn(file, git('show', `${start}:${file}`)) : 0,
      after: existsSync(path) ? choicesIn(file, readFileSync(path, 'utf8')) : 0,
    };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(report(changedFiles()).join('\n'));
