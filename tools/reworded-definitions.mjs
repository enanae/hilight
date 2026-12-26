#!/usr/bin/env node
/**
 * HiLight's own definitions whose text has changed since the last version, so that a definition a reader picked is
 * never lost (src/dictionary/reworded-definitions.ts).
 *
 *   node tools/reworded-definitions.mjs                  each changed text that has no line in src/dictionary/reworded/
 *   node tools/reworded-definitions.mjs --released 2.5.0 after a version is published: compare with it from now on
 *
 * The first prints one line for each: the language, the word, the text before, then the texts the word has today. Read
 * them by hand, and write "word<tab>text before<tab>text now" in src/dictionary/reworded/<language>.txt. Where no text
 * of today means the same, leave the last part empty: the reader's pick then stays as it is.
 *
 * tests/fixtures/last-version-definitions.txt says what the last version had, as a short fingerprint of each text, since
 * GitHub's checks have no earlier versions at hand. Its first line names the version and the commit.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const LAST_VERSION = new URL('tests/fixtures/last-version-definitions.txt', ROOT);
const REWORDED = 'src/dictionary/reworded';
/** The folders of HiLight's own definitions, and how many of a line's texts after the word class are definitions. */
const FOLDERS = { 'src/dictionary/glosses': Infinity, 'src/dictionary/grammar-senses': 1, 'src/dictionary/usual-senses': 1 };
/** The language of zh.txt, words-zh.txt, glosses-ko-learners.txt and zh-characters.txt. */
const LANGUAGE_OF_FILE = /^(?:glosses-|words-)?([a-z]{2})(?:-[a-z]+)?\.txt$/u;
/** Letters of a text's fingerprint: 24 bits, so that two of a language's 40,000 texts are seldom alike. */
const FINGERPRINT = 4;

/** The files as they are now. */
const today = {
  names: (folder) => readdirSync(new URL(`${folder}/`, ROOT)),
  read: (path) => readFileSync(new URL(path, ROOT), 'utf8'),
};

/** The files as they were at a commit. */
function filesAt(commit) {
  const git = (...args) => execFileSync('git', args, { cwd: fileURLToPath(ROOT), encoding: 'utf8', maxBuffer: 1 << 28 });
  return {
    names: (folder) => git('ls-tree', '--name-only', `${commit}:${folder}`).split('\n').filter(Boolean),
    read: (path) => git('show', `${commit}:${path}`),
  };
}

const linesOf = (text) => text.split('\n').filter((line) => line && !line.startsWith('#')).map((line) => line.split('\t').map((part) => part.trim()));

/** Each language's own definitions: every word's texts. */
export function ownDefinitions(files = today) {
  const languages = new Map();
  for (const [folder, most] of Object.entries(FOLDERS)) {
    for (const name of files.names(folder)) {
      const language = LANGUAGE_OF_FILE.exec(name)?.[1];
      if (!language) continue;
      const words = languages.get(language) ?? new Map();
      languages.set(language, words);
      for (const [word, , ...texts] of linesOf(files.read(`${folder}/${name}`))) {
        const known = words.get(word) ?? new Set();
        texts.slice(0, most).filter(Boolean).forEach((text) => known.add(text));
        if (known.size > 0) words.set(word, known);
      }
    }
  }
  return languages;
}

/** Each language's lines for changed texts: the word, the text before and the text now ("" where none means the same). */
export function rewordedLines() {
  const names = today.names(REWORDED);
  return new Map(names.map((name) => [name.slice(0, -'.txt'.length), linesOf(today.read(`${REWORDED}/${name}`)).map(([word, before, now = '']) => ({ word, before, now }))]));
}

export const fingerprint = (word, text) => createHash('sha256').update(`${word}\t${text}`).digest('base64').slice(0, FINGERPRINT);

/** What the last version had: its number, its commit, and the fingerprints of each language's texts. */
export function lastVersion() {
  const [first, ...lines] = readFileSync(LAST_VERSION, 'utf8').trimEnd().split('\n');
  const [version, commit] = first.split(' ');
  return { version, commit, fingerprints: new Map(lines.map((line) => [line.slice(0, 2), line.slice(3).match(new RegExp(`.{${FINGERPRINT}}`, 'gu')) ?? []])) };
}

const everyText = (words) => [...words].flatMap(([word, texts]) => [...texts].map((text) => ({ word, text })));

function keepAsLastVersion(version) {
  const commit = execFileSync('git', ['rev-parse', '--short', `v${version}^{commit}`], { cwd: fileURLToPath(ROOT), encoding: 'utf8' }).trim();
  const lines = [...ownDefinitions(filesAt(commit))].sort(([a], [b]) => (a < b ? -1 : 1)).map(([language, words]) => `${language} ${everyText(words).map(({ word, text }) => fingerprint(word, text)).sort().join('')}`);
  writeFileSync(LAST_VERSION, `${[`${version} ${commit}`, ...lines].join('\n')}\n`);
}

function printChangedWithoutLine() {
  const now = ownDefinitions();
  const lines = rewordedLines();
  for (const [language, words] of ownDefinitions(filesAt(lastVersion().commit))) {
    for (const { word, text } of everyText(words)) {
      const texts = now.get(language)?.get(word) ?? new Set();
      if (texts.has(text) || lines.get(language)?.some((line) => line.word === word && line.before === text)) continue;
      console.log([language, word, text, ...texts].join('\t'));
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [option, version] = process.argv.slice(2);
  if (option === '--released' && version) keepAsLastVersion(version);
  else printChangedWithoutLine();
}
