/**
 * Words written with a hyphen that the dictionary lists whole: French grand-mère (grandmother) and arc-en-ciel
 * (rainbow), Portuguese arco-íris (rainbow). The browser's splitter cuts at the hyphen, so grand-mère was "big" and
 * "mother", and arc-en-ciel "bow", "in" and "sky" (root-cause check, 14 Dec 2026). These languages also put a hyphen
 * between words (French dit-il, Portuguese disse-lhe), so only the listed words are joined, not every hyphenated run as
 * in Russian (tokenizer.ts).
 *
 * Each language's list (hyphenated-words/<lang>.txt) holds the hyphenated headwords of English Wiktionary's entries in
 * the language whose pieces are all common words, without the ones that end in a pronoun (a-t-il, allez-y, dá-lhe),
 * built by tools/build-hyphenated-words.py. It is loaded when a book in the language opens; until then the words are
 * cut as before.
 */
import { wordLists } from './word-lists';
import type { Token } from './tokenizer';

/** The most pieces a listed word has (arc-en-ciel has three, va-et-vient three, pomme-de-terre three). */
const MOST_PIECES = 5;
const HYPHEN = /^[-‐‑]$/u;

/** A list's words, one per line; `#` starts a comment. */
export function parseHyphenatedWords(text: string): ReadonlySet<string> {
  return new Set(text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#')));
}

const files = wordLists(import.meta.glob('./hyphenated-words/*.txt', { query: '?raw', import: 'default' }), parseHyphenatedWords);

/** Use this list for the language from now on; null stops joining its words. */
export const setHyphenatedWords = (language: string, words: Iterable<string> | null): void => files.set(language, words && new Set(words));

/**
 * Load the language's list and use it. Resolves true when it newly came into use (the page should split its words
 * again), false when it already was, the language has none, or it could not be loaded.
 */
export async function loadHyphenatedWords(language: string): Promise<boolean> {
  return files.now(language) === null && (await files.load(language)) !== null;
}

/** The tokens with each listed hyphenated word made one word, its pieces kept as its parts; the longest listed word first. */
export function withListedHyphens(tokens: Token[], language: string): Token[] {
  const list = files.now(language);
  if (!list) return tokens;
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const pieces = token.isWord ? listedRun(tokens, i, list, language) : 1;
    if (pieces === 1) {
      out.push(token);
      continue;
    }
    const run = tokens.slice(i, i + pieces * 2 - 1);
    out.push({ text: run.map((part) => part.text).join(''), isWord: true, parts: run.filter((part) => part.isWord).map((part) => part.text.toLocaleLowerCase(language)) });
    i += pieces * 2 - 2;
  }
  return out;
}

/** How many words from `start`, each joined to the next by one hyphen, make the longest listed word; 1 when none do. */
function listedRun(tokens: readonly Token[], start: number, list: ReadonlySet<string>, language: string): number {
  let text = tokens[start]!.text;
  let found = 1;
  for (let pieces = 2; pieces <= MOST_PIECES; pieces++) {
    const hyphen = tokens[start + pieces * 2 - 3];
    const word = tokens[start + pieces * 2 - 2];
    if (!hyphen || !word || hyphen.isWord || !HYPHEN.test(hyphen.text) || !word.isWord) break;
    text += `-${word.text}`;
    if (list.has(text.toLocaleLowerCase(language))) found = pieces;
  }
  return found;
}

/** Whether the language's list is in use (for splitting-key.ts): a list changes only with the app. */
export const hyphenatedWordsKey = (language: string): string => String(files.now(language) !== null);
