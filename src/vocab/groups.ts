/** Grouping of words by dictionary form, for the vocabulary panel. */
import type { WordLevel } from '../types';

export interface WordGroup {
  /** The dictionary form the words share, or the word itself. */
  key: string;
  words: WordLevel[];
}

/** Group words by dictionary form (the word itself when its form is unknown), sorted as the panel shows them. */
export function groupWords(words: WordLevel[], lemmas: ReadonlyMap<string, string | null>): WordGroup[] {
  const byKey = new Map<string, WordLevel[]>();
  for (const entry of words) {
    const key = lemmas.get(entry.word) ?? entry.word;
    const group = byKey.get(key);
    if (group) group.push(entry);
    else byKey.set(key, [entry]);
  }
  const groups = Array.from(byKey, ([key, members]) => ({
    key,
    words: members.sort((a, b) => a.word.localeCompare(b.word)),
  }));
  // Largest groups first, then alphabetical.
  return groups.sort((a, b) => b.words.length - a.words.length || a.key.localeCompare(b.key));
}
