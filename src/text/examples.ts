/**
 * Which sentences make good examples on a practice card (fix story S7): a
 * whole sentence of running text, not a contents line, a heading, a page
 * number or a piece cut short. And the sentence tidied: a quote mark that
 * opens or closes a quotation running on beyond it is dropped.
 */
import { isListLike, tokenize, wordKey, type Token } from './tokenizer';
import { primaryLanguage } from './word-key';

/** At least this many words (two where words are not set apart by spaces): "Once." or "Chapter two" is not an example. */
const LEAST_WORDS = 3;
/**
 * A whole sentence of this many words is short ("Estoy cantando."): shown only for a word with no better one. The
 * easiest stories have many, and Practice said "This book has no sentence with this word" (25 Dec 2026).
 */
const SHORT_WORDS = 2;
/** The same two where nothing marks the end of a sentence: fewer words are often a heading or a piece of a sentence. */
const LEAST_WORDS_UNMARKED = 6;
const SHORT_WORDS_UNMARKED = 4;
/**
 * Where a sentence may end, before any closing quote marks or brackets: with the marks of every script of the app's
 * languages (without Hindi's । nine in ten Hindi sentences were taken for headings, 25 Dec 2026).
 */
const SENTENCE_END = /[.!?…:;。！？；：‥؟؛۔।॥]$/u;
/** Closing quote marks and brackets after the end of a sentence. */
const CLOSERS = /[»"”’'›」』）)\]]+$/u;
/** A word glued to a number ("11Una", "página12"): a contents line or a page number in the text. */
const NUMBER_GLUED = /\d\p{L}|\p{L}\d/u;
/** A piece cut short at its start: it begins with a lowercase letter. */
const STARTS_LOWER = /^\p{Ll}/u;

const PAIRS: Record<string, string> = { '«': '»', '“': '”', '„': '“', '‹': '›', '「': '」', '『': '』', '‘': '’' };
const OPENERS = new Set(Object.keys(PAIRS));
const CLOSING = new Set(Object.values(PAIRS));

/** How good an example a sentence makes: whole running text, or a whole sentence of only two words (SHORT_WORDS). */
export type ExampleQuality = 'good' | 'short';

/** How good an example the sentence makes; null when it makes none. */
export function exampleQuality(sentence: string, language: string): ExampleQuality | null {
  const text = sentence.trim();
  return looksWhole(text, language) ? qualityByLength(tokenize(text, language), language) : null;
}

/** Whether the sentence is whole running text, good to show as an example. */
export function isGoodExample(sentence: string, language: string): boolean {
  return exampleQuality(sentence, language) === 'good';
}

/**
 * The words of a sentence that makes an example (as keysOfSentence gives them) and how good it is, or null for one that
 * makes none. For a whole book's sentences: each is split into words once, and not at all when its marks alone rule it
 * out.
 */
export function keysOfExample(sentence: string, language: string): { keys: Map<string, WordUse>; quality: ExampleQuality } | null {
  const text = sentence.trim();
  if (!looksWhole(text, language)) return null;
  const tokens = tokenize(text, language);
  const quality = qualityByLength(tokens, language);
  return quality && { keys: keysOfTokens(tokens, language), quality };
}

function qualityByLength(tokens: readonly Token[], language: string): ExampleQuality | null {
  const words = tokens.filter((token) => token.isWord).length;
  const [good, short] = fewestWords(language);
  if (words >= good) return 'good';
  return words >= short ? 'short' : null;
}

/** The fewest words of a good example, and of a short one. */
function fewestWords(language: string): [good: number, short: number] {
  if (endsUnmarked(language)) return [LEAST_WORDS_UNMARKED, SHORT_WORDS_UNMARKED];
  return hasNoSpaces(language) ? [SHORT_WORDS, SHORT_WORDS] : [LEAST_WORDS, SHORT_WORDS];
}

/** Whether the language writes no mark at the end of a sentence, only a space: Thai. */
const endsUnmarked = (language: string): boolean => primaryLanguage(language) === 'th';

/** Whether the text starts and ends as a sentence does and is no list or contents line, told without its words. */
function looksWhole(text: string, language: string): boolean {
  if (!endsUnmarked(language) && !SENTENCE_END.test(text.replace(CLOSERS, ''))) return false;
  if (STARTS_LOWER.test(text)) return false;
  // A page of a glossary or an index kept as one sentence before R22 (an encounter saved then).
  if (isListLike(text)) return false;
  return !NUMBER_GLUED.test(text);
}

/**
 * The most an example shows, in characters (R22, Ruth): about seven lines of a practice card on a phone, so that the
 * card's definition or answer under it stays in view. Fewer where words are not set apart by spaces, as each
 * character there carries more.
 */
const MOST_CHARS = 200;
const MOST_CHARS_NO_SPACES = 80;
const ELLIPSIS = '…';

/**
 * The sentence, or where it is longer than an example shows, the stretch of it around the word (the first word whose
 * key `isWord` takes, else its start), cut between words with an ellipsis where it was cut.
 */
export function clipAroundWord(sentence: string, language: string, isWord: (key: string) => boolean): string {
  if (sentence.length <= mostChars(language)) return sentence;
  let at = 0;
  let from = 0;
  let to = 0;
  for (const token of tokenize(sentence, language)) {
    if (token.isWord && isWord(wordKey(token, language))) {
      from = at;
      to = at + token.text.length;
      break;
    }
    at += token.text.length;
  }
  return clipAround(sentence, from, to, language);
}

function mostChars(language: string): number {
  return hasNoSpaces(language) ? MOST_CHARS_NO_SPACES : MOST_CHARS;
}

/**
 * The text cut to the most an example shows around from..to (the word, in characters), about a third of it before
 * the word, between words where the language sets them apart by spaces.
 */
export function clipAround(text: string, from: number, to: number, language: string): string {
  const { start, end } = stretchAround(text, from, to, mostChars(language), !hasNoSpaces(language));
  const middle = text.slice(start, end).trim().replace(/[\s,;:–—-]+$/u, '');
  return end - start === text.length ? text : `${start > 0 ? ELLIPSIS : ''}${middle}${end < text.length ? ELLIPSIS : ''}`;
}

/** The stretch of at most `most` characters around from..to (see clipAround), cut between words where `spaced`; the whole text when it is no longer. */
export function stretchAround(text: string, from: number, to: number, most: number, spaced: boolean): { start: number; end: number } {
  if (text.length <= most) return { start: 0, end: text.length };
  let start = Math.max(0, Math.min(from - Math.floor((most - (to - from)) / 3), text.length - most));
  let end = Math.min(text.length, start + most);
  if (spaced) {
    if (start > 0) {
      const space = text.indexOf(' ', start);
      if (space !== -1 && space < from) start = space + 1;
    }
    if (end < text.length) {
      const space = text.lastIndexOf(' ', end);
      if (space > to) end = space;
    }
  }
  return { start, end };
}

/** Whether an example shows the sentence whole, uncut (clipAroundWord). */
export const fitsExample = (sentence: string, language: string): boolean => sentence.length <= mostChars(language);

/** Languages written without spaces between words: a short sentence there may still have few words. */
function hasNoSpaces(language: string): boolean {
  return ['ja', 'zh', 'th', 'lo', 'km', 'my'].includes(primaryLanguage(language));
}

/**
 * The sentence without a quote mark that opens a quotation it does not close
 * (at its start) or closes one it did not open (at its end), and with plain
 * double quotes when there is an odd number of them, at either end.
 */
export function tidyExample(sentence: string): string {
  let text = sentence.trim();
  const first = text[0];
  if (first && OPENERS.has(first) && !text.includes(PAIRS[first]!, 1)) text = text.slice(1).trimStart();
  const last = text.at(-1);
  if (last && CLOSING.has(last)) {
    const opener = Object.keys(PAIRS).find((o) => PAIRS[o] === last && o !== last);
    if (opener && !text.slice(0, -1).includes(opener)) text = text.slice(0, -1).trimEnd();
  }
  if ((text.match(/"/g) ?? []).length % 2 === 1) {
    if (text.startsWith('"')) text = text.slice(1).trimStart();
    else if (text.endsWith('"')) text = text.slice(0, -1).trimEnd();
  }
  return text;
}

/** Languages that write every noun with a capital letter: there a capital in mid-sentence says nothing about a name. */
const NOUNS_WITH_CAPITALS = new Set(['de', 'lb']);
/** A word that starts with a capital letter. */
const STARTS_UPPER = /^\p{Lu}/u;

/**
 * Whether a capital in mid-sentence marks a name in this language: not where every noun has one (German), and
 * never in a script without capitals (the test then never matches).
 */
function capitalsMarkNames(language: string): boolean {
  return !NOUNS_WITH_CAPITALS.has(primaryLanguage(language));
}

/** How a sentence uses a word: only as part of a name, or as the word it is. */
export interface WordUse {
  onlyInNames: boolean;
}

/**
 * The words of a sentence by key, each with whether it stands there only as part of a name: a stored name, or a word
 * printed with a capital letter that is not the sentence's first word ("Nick Casi Decapitado": that sentence is no
 * example of casi, Ane 10 Dec).
 */
export function keysOfSentence(sentence: string, language: string): Map<string, WordUse> {
  return keysOfTokens(tokenize(sentence, language), language);
}

function keysOfTokens(tokens: readonly Token[], language: string): Map<string, WordUse> {
  const keys = new Map<string, WordUse>();
  const capitals = capitalsMarkNames(language);
  let first = true;
  for (const token of tokens) {
    if (!token.isWord) continue;
    const atStart = first;
    first = false;
    const inName = token.isName === true || (capitals && !atStart && STARTS_UPPER.test(token.text));
    const key = wordKey(token, language);
    keys.set(key, { onlyInNames: inName && (keys.get(key)?.onlyInNames ?? true) });
  }
  return keys;
}

/** Whether the word (keys that `isWord` takes) stands in the sentence only as part of a name, so that it is no example of it. */
export function onlyInNames(sentence: string, language: string, isWord: (key: string) => boolean): boolean {
  const uses = [...keysOfSentence(sentence, language)].filter(([key]) => isWord(key));
  return uses.length > 0 && uses.every(([, use]) => use.onlyInNames);
}
