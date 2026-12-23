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
  return placesOf(words, language).compare;
}

interface Places {
  compare: NameOrder;
  /** The words given a place. */
  has(word: string): boolean;
  size: number;
}

function placesOf(words: Iterable<string>, language?: string): Places {
  const collator = new Intl.Collator(language);
  const sorted = [...new Set(words)].sort(collator.compare);
  const place = new Map<string, number>();
  let rank = 0;
  sorted.forEach((word, i) => {
    // Words the collator counts as the same share a place, so that a tie stays a tie.
    if (i > 0 && collator.compare(sorted[i - 1]!, word) !== 0) rank++;
    place.set(word, rank);
  });
  const compare: NameOrder = (a, b) => {
    const placeOfA = place.get(a);
    const placeOfB = place.get(b);
    return placeOfA !== undefined && placeOfB !== undefined ? placeOfA - placeOfB : collator.compare(a, b);
  };
  return { compare, has: (word) => place.has(word), size: place.size };
}

/** The order last put together per language, for keptNameOrder. */
const kept = new Map<string, Places>();
/** Words past this share of the kept ones without a place put the order together again (each costs a collator compare). */
const NEW_SHARE = 0.05;
const NEW_AT_LEAST = 50;

/**
 * nameOrder, kept per language from one call to the next: Vocabulary put its whole list in order again at every
 * opening after a level was given (15,000 words, 220 ms of each opening at 4x slower, 23 Dec 2026), though one word
 * had changed. Words that came since are compared by the collator, which keeps the same order; once they are many
 * the order is put together again.
 */
export function keptNameOrder(words: readonly string[], language = ''): NameOrder {
  const known = kept.get(language);
  if (known) {
    const limit = Math.max(NEW_AT_LEAST, known.size * NEW_SHARE);
    let missing = 0;
    for (const word of words) if (!known.has(word) && ++missing > limit) break;
    if (missing <= limit) return known.compare;
  }
  const places = placesOf(words, language || undefined);
  kept.set(language, places);
  return places.compare;
}
