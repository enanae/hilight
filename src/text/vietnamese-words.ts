/**
 * Vietnamese words of more than one syllable. Vietnamese writes a space
 * between syllables, not between words, so the browser's splitter gives "xe
 * đạp" (bicycle) as the two words "xe" and "đạp". With the word list in use,
 * syllables that together make a word of the list become one word, the longest
 * first, as Chinese words are found in CC-CEDICT: "xe đạp" is one word, saved
 * and looked up on Wiktionary under that form.
 *
 * The list (vietnamese-words-list.ts, about 20,000 words, 85 kB compressed) is
 * its own chunk, loaded when a Vietnamese book opens; until then, and if it
 * fails to load, each syllable is a word as before. Levels saved for single
 * syllables stay where they are: a joined word is a new word.
 *
 * Matching ignores case and how the marks are stored (NFC or NFD); the
 * printed text is kept as it is.
 */
import { wordKeyOf } from './word-key';
import type { Token } from './tokenizer';

/** The most syllables a word of the list has. */
const MAX_SYLLABLES = 4;
/** Two syllables of one word are separated by one space (a line break or no-break space in some books). */
const BETWEEN_SYLLABLES = /^[  \t\r\n]$|^\r\n$/u;

/** A space other than the plain one. */
const OTHER_SPACE = /[^\S ]/u;

let words: ReadonlySet<string> | null = null;
let loading: Promise<boolean> | null = null;

/** Use this word list from now on; null goes back to one word per syllable. */
export function setVietnameseWords(list: ReadonlySet<string> | null): void {
  words = list;
}

/** Whether the word list is in use. */
export function hasVietnameseWords(): boolean {
  return words !== null;
}

/** The list's text (one word per line) as a set. */
export function parseVietnameseWords(text: string): Set<string> {
  return new Set(text.split('\n').filter(Boolean));
}

/**
 * Load the word list from its chunk and use it. Resolves true when it was
 * newly put in use (the page should split its words again), false when it
 * already was or could not be loaded.
 */
export function loadVietnameseWords(): Promise<boolean> {
  if (words) return Promise.resolve(false);
  loading ??= import('./vietnamese-words-list')
    .then((module) => {
      setVietnameseWords(parseVietnameseWords(module.default));
      return true;
    })
    .catch((error: unknown) => {
      console.warn('[hilight] the Vietnamese word list did not load; each syllable stays a word', error);
      return false;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

const keyOf = (text: string) => wordKeyOf(text, 'vi').replace(/\s+/gu, ' ');

/** How many tokens from `start` make the longest word of the list (an odd count: syllables and the spaces between), or 1. */
function longestWord(tokens: readonly Token[], start: number, list: ReadonlySet<string>): number {
  let best = 1;
  let text = tokens[start]!.text;
  for (let syllables = 2, end = start + 2; syllables <= MAX_SYLLABLES && end < tokens.length; syllables++, end += 2) {
    const gap = tokens[end - 1]!;
    const next = tokens[end]!;
    if (gap.isWord || !BETWEEN_SYLLABLES.test(gap.text) || !next.isWord) break;
    text += gap.text + next.text;
    if (list.has(keyOf(text))) best = end - start + 1;
  }
  return best;
}

/** The tokens with the syllables of each word of the list joined into one word token. */
export function joinVietnameseWords(tokens: Token[], list: ReadonlySet<string> | null = words): Token[] {
  if (!list) return tokens;
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const count = token.isWord ? longestWord(tokens, i, list) : 1;
    if (count === 1) {
      out.push(token);
      continue;
    }
    const text = tokens
      .slice(i, i + count)
      .map((part) => part.text)
      .join('');
    // Saved and looked up with one plain space between the syllables, however the book spaces them.
    out.push(OTHER_SPACE.test(text) ? { text, isWord: true, lemma: keyOf(text) } : { text, isWord: true });
    i += count - 1;
  }
  return out;
}
