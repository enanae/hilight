/**
 * A trial (V.4 in docs/phrase-selection-plan.md): words of a phrase set aside
 * as its surroundings. In the phrase's sheet the reader can set a word aside
 * ("sin" in "sin darse cuenta"); the expression is then the other words, and
 * it is recognised in full wherever they occur in order, with grammar words
 * or, in a set-aside word's place, any one word between them (chunks.ts). At
 * least two words stay. Kept in the phrase's row as `aside`: the places of the
 * words set aside.
 *
 * To remove the trial: delete this file, the `aside` field in db.ts and its
 * line in cleanPhrase (store.ts), and the uses of expressionOf (chunks.ts),
 * cleanAside (store.ts) and AsideToggle / asideAfter (PhraseSheet.tsx).
 */
import type { SavedPhrase } from './db';

/** The fewest words an expression keeps. */
export const LEAST_KEPT = 2;

/** The expression a phrase stands for: its words not set aside, and before each after the first how many set-aside words stood there (absent when none is set aside). */
export function expressionOf(phrase: Pick<SavedPhrase, 'words' | 'aside'>): { words: string[]; gaps?: number[] } {
  const aside = new Set(phrase.aside ?? []);
  if (aside.size === 0) return { words: phrase.words };
  const words: string[] = [];
  const gaps: number[] = [];
  let skipped = 0;
  phrase.words.forEach((word, i) => {
    if (aside.has(i)) {
      if (words.length > 0) skipped++;
      return;
    }
    if (words.length > 0) gaps.push(skipped);
    skipped = 0;
    words.push(word);
  });
  return words.length >= LEAST_KEPT ? { words, gaps } : { words: phrase.words };
}

/** A stored `aside` value cleaned: places inside the phrase, sorted, leaving at least two words; undefined for none. */
export function cleanAside(value: unknown, length: number): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const places = [...new Set(value.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < length))].sort((a, b) => a - b);
  return places.length > 0 && length - places.length >= LEAST_KEPT ? places : undefined;
}

/** The places set aside after the word at `place` is set aside or brought back; unchanged when too few words would stay. */
export function asideAfter(aside: readonly number[], place: number, length: number): number[] {
  const next = aside.includes(place) ? aside.filter((p) => p !== place) : [...aside, place].sort((a, b) => a - b);
  return length - next.length >= LEAST_KEPT ? next : [...aside];
}
