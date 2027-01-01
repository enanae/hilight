/**
 * The language of a text in the Latin alphabet, told by its most common little words (story O2). A book's own
 * label is often wrong: a Spanish book from an online library may say it is English. Only a clear answer is given,
 * so that a book's label stands unless its text plainly says otherwise.
 */
import { OFFERED } from '../languages/all';
import { wordKeyOf } from './word-key';


const wordSet = (words: string): ReadonlySet<string> => new Set(words.split(' '));

/** The commonest words of each language that has a list: those the alphabet does not tell. */
const WORDS = new Map(OFFERED.filter(({ writing }) => writing.commonWords !== 'no').map(({ code, writing }) => [code, wordSet(writing.commonWords)]));

/** Words a sample has at least before its language is told. */
const MIN_WORDS = 50;
/** The share of a sample's words that are common words of the language told, at least. */
const MIN_SHARE = 0.15;
/** How many times the runner-up's count the winner's must be, at least: Danish and Norwegian, say, stay untold. */
const MARGIN = 1.4;

/**
 * The sample's words as the lists write them: keyed by no language's rules (src/text/word-key.ts): composed (a
 * Vietnamese or Turkish book may store "ủ" or "ç" as a letter and a separate mark), lower case, the Turkish İ as i.
 */
function wordsOf(sample: string): string[] {
  return wordKeyOf(sample, 'und').match(/\p{L}[\p{L}\p{M}]*/gu) ?? [];
}

/** How far ahead of a third language two close ones must be (Swedish shares many of their little words too). */
const CLOSE_MARGIN = 1.15;

/** Languages that share their common words with another, each with the little words the other spells its own way. */
const CLOSE = new Map(OFFERED.flatMap(({ code, writing: { wordsUnlikeNeighbour: close } }) => (typeof close === 'object' ? [[code, { other: close.neighbour, own: wordSet(close.words) }] as const] : [])));

/**
 * Of two close languages level on common words, the one whose own spellings the sample has more of; null when those
 * do not tell either. A Danish text file opened as Spanish when Danish and Norwegian stayed untold (red team 21 Dec, F1).
 */
function closeWinner(words: readonly string[], first: string, second: string): string | null {
  if (CLOSE.get(first)?.other !== second) return null;
  const own = (language: string) => words.filter((word) => CLOSE.get(language)!.own.has(word)).length;
  const [a, b] = [own(first), own(second)];
  if (a === b) return null;
  return a > b ? first : second;
}

/** The language of a sample of text by its common words, or null when the sample is short or no language clearly wins. */
export function languageOfWords(sample: string): string | null {
  const words = wordsOf(sample);
  if (words.length < MIN_WORDS) return null;
  const counts = [...WORDS].map(([language, common]) => ({ language, count: words.filter((word) => common.has(word)).length }));
  counts.sort((a, b) => b.count - a.count);
  const [first, second, third] = counts;
  if (!first || first.count < words.length * MIN_SHARE) return null;
  if (!second || first.count >= second.count * MARGIN) return first.language;
  // Level with a close language, and clearly ahead of every other: their own spellings tell them apart.
  return !third || first.count >= third.count * CLOSE_MARGIN ? closeWinner(words, first.language, second.language) : null;
}
