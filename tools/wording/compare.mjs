// Prints the reader text that is new or changed between two extractions, and
// flags words from RULES.md's "never use" list and the old side of its
// settled-words table, wherever they appear in the newer extraction.
//
// Flags vague promises (rule 6) and the hints in patterns.mjs (rules 7 to 9).
// Usage: node tools/wording/compare.mjs <before.jsonl> <after.jsonl>
// Make each file with extract.mjs (run it in a worktree of the older commit for <before>).

import { readFileSync } from 'node:fs';
import { lineHints } from './patterns.mjs';

// Old or banned words, matched as whole words. "line" is left to the reader,
// because a line of text is fine.
const OLD_WORDS = [
  /\bquiet(er)?\b/i, /\bmeanings?\b/i, /\bsay it\b/i, /\bfootline\b/i, /\bshelf\b/i, /\bsitting\b/i,
  /\boff the path\b/i, /\bnot for me\b/i, /\bgive back\b/i, /\bword data\b/i, /\bdiary\b/i, /\bcopies\b/i,
  /\bstart page\b/i, /\bmet\b/i, /\bout of practice\b/i, /\bunmarked\b/i,
  /\bwhat leaves this device\b/i, /\bsay hello\b/i, /\bwhat changed\b/i, /\bin one go\b/i,
];
// Vague promises and dead ends (RULES.md rule 6): a retry that says neither what nor when, "later" with no time,
// a failure with no next step. Flagged wherever they appear, not only in new text.
const VAGUE = [
  /\bwill try again\b(?![^.]*\b(every|in \d|when|once|after)\b)/i,
  /\btry again later\b/i,
  /\b(something went wrong|could not [a-z ]+|failed)\.\s*$/i,
  /\bmay not (work|be saved)\.\s*$/i,
];
// Lines that end without a next step because the step is beside them: a Try again button, or a second line under it.
const NEXT_STEP_BESIDE = new Set([
  'Could not get a translation here.', // Try again, beside it (PhraseTranslation)
  'Could not reach the dictionary.', // Try again, beside it (Sort and Practice cards)
  'Could not find this line in the book.', // its second line says what to open (DiaryBook)
]);
const SYMBOLS_AS_WORDS = /\s[·›‹→↓↑\/]\s|^[·›‹→]\s|\s[·›‹→]$/;

const read = (path) => readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
const [beforePath, afterPath] = process.argv.slice(2);
if (!beforePath || !afterPath) throw new Error('Usage: compare.mjs <before.jsonl> <after.jsonl>');
const before = new Set(read(beforePath).map((entry) => entry.text));
const after = read(afterPath);

const fresh = after.filter((entry) => !before.has(entry.text));
console.log(`## New or changed text (${fresh.length})`);
for (const entry of fresh) console.log(`${entry.file}:${entry.line} [${entry.kind}] ${entry.text}`);

const vague = after.filter((entry) => !NEXT_STEP_BESIDE.has(entry.text) && VAGUE.some((pattern) => pattern.test(entry.text)));
console.log(`\n## Vague promises or a failure with no next step (${vague.length}); rule 6, read each in context`);
for (const entry of vague) console.log(`${entry.file}:${entry.line} [${entry.kind}] ${entry.text}`);

const hinted = after.filter((entry) => lineHints(entry.text).length > 0);
console.log(`\n## Things that act, own things or sound machine-written (${hinted.length}); rules 7-9, read each in context`);
for (const entry of hinted) console.log(`${entry.file}:${entry.line} [${lineHints(entry.text).join('; ')}] ${entry.text}`);

const flagged = after.filter((entry) => OLD_WORDS.some((word) => word.test(entry.text)) || SYMBOLS_AS_WORDS.test(entry.text));
console.log(`\n## Old words or symbols anywhere (${flagged.length}); code and comments may show up here, so read each in context`);
for (const entry of flagged) console.log(`${entry.file}:${entry.line} [${entry.kind}] ${entry.text}`);
