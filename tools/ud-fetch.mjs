#!/usr/bin/env node
/**
 * Fetches the Universal Dependencies treebanks of tools/ud-treebanks.json (shallow git clones, about 900 MB) and prints,
 * per language, the files the build tools take: `<lang> <train and dev .conllu files...>`.
 *
 *   node tools/ud-fetch.mjs [dir]          (default /tmp/ud)
 *   node tools/ud-fetch.mjs [dir] --test   (the test files instead, for measuring)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const test = args.includes('--test');
const dir = args.find((arg) => !arg.startsWith('--')) ?? '/tmp/ud';
const { languages } = JSON.parse(readFileSync(new URL('./ud-treebanks.json', import.meta.url), 'utf8'));
mkdirSync(dir, { recursive: true });

for (const [language, treebanks] of Object.entries(languages)) {
  const files = [];
  for (const { repo } of treebanks) {
    const target = join(dir, repo);
    if (!existsSync(target)) execFileSync('git', ['clone', '-q', '--depth', '1', `https://github.com/UniversalDependencies/${repo}`, target], { stdio: 'inherit' });
    // A treebank with only a test file (the PUD ones) builds from it; it then has nothing to measure on.
    const all = readdirSync(target).filter((file) => file.endsWith('.conllu'));
    const hasTrain = all.some((file) => /-(?:train|dev)\.conllu$/u.test(file));
    const picked = all.filter((file) => (test ? hasTrain && file.endsWith('-test.conllu') : !hasTrain || !file.endsWith('-test.conllu')));
    files.push(...picked.map((file) => join(target, file)));
  }
  console.log([language, ...files].join(' '));
}
