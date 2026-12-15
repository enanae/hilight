/** Grouping of words by dictionary form, for the vocabulary panel. */
import type { WordLevel } from '../types';
import { nameOrder, type NameOrder } from './name-order';

export interface WordGroup {
  /** The dictionary form the words share, or the word itself. */
  key: string;
  words: WordLevel[];
  /** The sum of the words' occurrences, when counts were given. */
  count?: number;
}

/** How groups are ordered when occurrence counts are known. */
export type CountOrder = 'frequency' | 'alphabetical';

/** Occurrences of each word (a word missing from the map counts 0) and the order to apply. */
export interface Counts {
  counts: ReadonlyMap<string, number>;
  order: CountOrder;
}

/**
 * Group words by dictionary form (the word itself when its form is unknown), sorted as the panel shows them.
 * Without counts: largest group first, words alphabetical. With counts and 'frequency': most occurrences first,
 * for groups by the sum of their words. With counts and 'alphabetical': groups and words alphabetical.
 * Ties break alphabetically, by `compare`: give it the language's order (nameOrder), Norwegian Å after Z, not with A
 * (R17, Kasia). Without it, the words are put in order once here.
 */
export function groupWords(words: WordLevel[], lemmas: ReadonlyMap<string, string | null>, counts?: Counts, compare?: NameOrder): WordGroup[] {
  compare ??= nameOrder(wordsAndForms(words, lemmas));
  const byKey = new Map<string, WordLevel[]>();
  for (const entry of words) {
    const key = lemmas.get(entry.word) ?? entry.word;
    const group = byKey.get(key);
    if (group) group.push(entry);
    else byKey.set(key, [entry]);
  }
  const alphabetical = (a: WordLevel, b: WordLevel): number => compare(a.word, b.word);
  if (!counts) {
    const groups = Array.from(byKey, ([key, members]) => ({ key, words: members.sort(alphabetical) }));
    return groups.sort((a, b) => b.words.length - a.words.length || compare(a.key, b.key));
  }

  const countOf = (word: string): number => counts.counts.get(word) ?? 0;
  const byFrequency = counts.order === 'frequency';
  const groups = Array.from(byKey, ([key, members]) => ({
    key,
    words: members.sort(byFrequency ? (a, b) => countOf(b.word) - countOf(a.word) || alphabetical(a, b) : alphabetical),
    count: members.reduce((sum, w) => sum + countOf(w.word), 0),
  }));
  return groups.sort((a, b) => (byFrequency ? b.count - a.count : 0) || compare(a.key, b.key));
}

/** Every word a grouping of `words` compares: the words themselves and their dictionary forms. */
export function wordsAndForms(words: readonly WordLevel[], lemmas: ReadonlyMap<string, string | null>): string[] {
  const all = words.map((entry) => entry.word);
  for (const entry of words) {
    const form = lemmas.get(entry.word);
    if (form) all.push(form);
  }
  return all;
}
