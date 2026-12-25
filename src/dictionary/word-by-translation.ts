/**
 * A word with no dictionary entry, read off the translation of its sentence
 * (follow-up F1): the sentence is translated on this device with the word and
 * without it, and the words only the first translation has are the word's
 * part. "Nadaban en el estanque" and "Nadaban en el" give "pond" (with "the",
 * which both have, left out).
 */

/** At most this many words make a word's part; more means the two translations went apart, not the word. */
export const MOST_WORDS = 4;

const tokens = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];

/** The words of `whole` that `without` does not have, in order: what the word adds to its sentence's translation. */
export function wordsAdded(whole: string, without: string): string[] {
  const left = new Map<string, number>();
  for (const w of tokens(without)) left.set(w.toLowerCase(), (left.get(w.toLowerCase()) ?? 0) + 1);
  const added: string[] = [];
  for (const w of tokens(whole)) {
    const key = w.toLowerCase();
    const n = left.get(key) ?? 0;
    if (n > 0) left.set(key, n - 1);
    else added.push(w);
  }
  return added;
}

/** The words of `whole` that `without` does not have, in order; null when there are none or too many. */
export function wordFromTranslations(whole: string, without: string): string | null {
  const added = wordsAdded(whole, without);
  return added.length > 0 && added.length <= MOST_WORDS ? added.join(' ') : null;
}

/** The sentence without the word: its text before and after, with one space between. */
export function sentenceWithout(before: string, after: string): string {
  return `${before.trimEnd()} ${after.trimStart()}`.trim();
}
