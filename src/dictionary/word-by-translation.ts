/**
 * A word with no dictionary entry, read off the translation of its sentence
 * (follow-up F1): the sentence is translated on this device with the word and
 * without it, and the words only the first translation has are the word's
 * part. "Nadaban en el estanque" and "Nadaban en el" give "pond" (with "the",
 * which both have, left out).
 */

/** At most this many words make a word's part, counted from the first to the last; more means the two translations went apart, not the word. */
export const MOST_WORDS = 4;

const tokens = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];

/** The words a word adds to its sentence's translation, in order. */
export interface AddedWords {
  words: string[];
  /** Where each of them stands, counted in words. */
  places: number[];
}

/**
 * Whether words at these places stand too far apart to be one word's: the two translations were worded differently, so
 * not all of them are its own (Danish "end", than, added "financial" and "prostitute", from either end of a long
 * sentence, 23 Dec 2026).
 */
export function farApart(places: readonly number[]): boolean {
  return places.length > 0 && places.at(-1)! - places[0]! + 1 > MOST_WORDS;
}

/** How many tokens two texts share from their start. */
function sameFromStart(a: readonly string[], b: readonly string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n]!.toLowerCase() === b[n]!.toLowerCase()) n++;
  return n;
}

/**
 * The words of `whole` that `without` does not have. The texts are compared between what they share at the start and
 * at the end, so that a word they both have more than once is found at the right place: "part of a smear campaign …
 * is a government-supporting attempt" adds the first "a", not the second (Danish smædekampagne, 23 Dec 2026).
 */
export function wordsAdded(whole: string, without: string): AddedWords {
  const [wholeTokens, withoutTokens] = [tokens(whole), tokens(without)];
  const start = sameFromStart(wholeTokens, withoutTokens);
  const [between, betweenWithout] = [wholeTokens.slice(start), withoutTokens.slice(start)];
  const end = sameFromStart([...between].reverse(), [...betweenWithout].reverse());
  const left = new Map<string, number>();
  for (const w of betweenWithout.slice(0, betweenWithout.length - end)) left.set(w.toLowerCase(), (left.get(w.toLowerCase()) ?? 0) + 1);
  const added: { word: string; at: number }[] = [];
  for (const [at, word] of between.slice(0, between.length - end).entries()) {
    const key = word.toLowerCase();
    const n = left.get(key) ?? 0;
    if (n > 0) left.set(key, n - 1);
    else added.push({ word, at });
  }
  return { words: added.map(({ word }) => word), places: added.map(({ at }) => at) };
}

/** The words of `whole` that `without` does not have, as one text; null when there are none or they stand far apart. */
export function wordFromTranslations(whole: string, without: string): string | null {
  const { words, places } = wordsAdded(whole, without);
  return words.length > 0 && !farApart(places) ? words.join(' ') : null;
}

/** The sentence without the word: its text before and after, with one space between. */
export function sentenceWithout(before: string, after: string): string {
  return `${before.trimEnd()} ${after.trimStart()}`.trim();
}
