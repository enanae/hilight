/**
 * Alphabet order for long lists of words, in the language's own order (Intl.Collator: Norwegian Å after Z).
 *
 * A collator's compare is slow next to comparing two numbers, and a sort calls it about n·log n times: Vocabulary's
 * book of 15,000 words sorted its rows with it twice on opening, and again at each key typed in its search (300 ms at
 * 4x slower). Here the words are put in order once, and every later comparison of two of them compares their places.
 */

/** Compares two words: below 0 when `a` comes first, 0 when the language counts them as the same, above 0 after. */
export type NameOrder = (a: string, b: string) => number;

/**
 * The order of `words` in `language`. Words that were not given are compared by the collator itself, so the order
 * holds for any word, only faster for the ones given.
 */
export function nameOrder(words: Iterable<string>, language?: string): NameOrder {
  const collator = new Intl.Collator(language);
  const sorted = [...new Set(words)].sort(collator.compare);
  const place = new Map<string, number>();
  let rank = 0;
  sorted.forEach((word, i) => {
    // Words the collator counts as the same share a place, so that a tie stays a tie.
    if (i > 0 && collator.compare(sorted[i - 1]!, word) !== 0) rank++;
    place.set(word, rank);
  });
  return (a, b) => {
    const placeOfA = place.get(a);
    const placeOfB = place.get(b);
    return placeOfA !== undefined && placeOfB !== undefined ? placeOfA - placeOfB : collator.compare(a, b);
  };
}
