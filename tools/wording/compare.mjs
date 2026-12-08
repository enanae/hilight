// Prints the reader text that is new or changed between two extractions, and
// flags words from RULES.md's "never use" list and the old side of its
// settled-words table, wherever they appear in the newer extraction.
//
// Usage: node tools/wording/compare.mjs <before.jsonl> <after.jsonl>
// Make each file with extract.mjs (run it in a worktree of the older commit for <before>).

import { readFileSync } from 'node:fs';

// Old or banned words, matched as whole words. "line" is left to the reader,
// because a line of text is fine.
const OLD_WORDS = [
  /\bquiet(er)?\b/i, /\bmeanings?\b/i, /\bsay it\b/i, /\bfootline\b/i, /\bshelf\b/i, /\bsitting\b/i,
  /\boff the path\b/i, /\bnot for me\b/i, /\bgive back\b/i, /\bword data\b/i, /\bdiary\b/i, /\bcopies\b/i,
  /\bstart page\b/i, /\bmet\b/i, /\bout of practice\b/i, /\bunmarked\b/i, /\brecent books\b/i,
  /\bwhat leaves this device\b/i, /\bsay hello\b/i, /\bwhat changed\b/i, /\bin one go\b/i,
];
const SYMBOLS_AS_WORDS = /\s[·›‹→↓↑\/]\s|^[·›‹→]\s|\s[·›‹→]$/;

const read = (path) => readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const [beforePath, afterPath] = process.argv.slice(2);
if (!beforePath || !afterPath) throw new Error('Usage: compare.mjs <before.jsonl> <after.jsonl>');
const before = new Set(read(beforePath).map((entry) => entry.text));
const after = read(afterPath);

const fresh = after.filter((entry) => !before.has(entry.text));
console.log(`## New or changed text (${fresh.length})`);
for (const entry of fresh) console.log(`${entry.file}:${entry.line} [${entry.kind}] ${entry.text}`);

const flagged = after.filter((entry) => OLD_WORDS.some((word) => word.test(entry.text)) || SYMBOLS_AS_WORDS.test(entry.text));
console.log(`\n## Old words or symbols anywhere (${flagged.length}); code and comments may show up here, so read each in context`);
for (const entry of flagged) console.log(`${entry.file}:${entry.line} [${entry.kind}] ${entry.text}`);
