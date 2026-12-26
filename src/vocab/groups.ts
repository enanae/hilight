/** Grouping of words by dictionary form, for the vocabulary panel. */
import type { WordLevel } from '../types';
import { sameWord, spellingKeyOf } from '../text/word-key';
import { nameOrder, type NameOrder } from './name-order';

export interface WordGroup {
  /** The dictionary form the words share, or the word itself. */
  key: string;
  words: WordLevel[];
  /** The key as the dictionary writes it, where that differs: Schwester for schwester. Shown and looked up; levels go by the key. */
  asWritten?: string;
  /** The sum of the words' occurrences, when counts were given. */
  count?: number;
}

/** The word as it is shown and looked up in the dictionary: a level, a note or a list goes by the group's key. */
export const writtenWord = (group: WordGroup): string => group.asWritten ?? group.key;

/** Each word's row, by the key its level is saved under, and how the dictionary writes the keys it spells otherwise. */
export interface RowKeys {
  keys: Map<string, string>;
  asWritten: Map<string, string>;
}

/**
 * The key of each word's row. A dictionary form is spelled as saved words are (spellingKeyOf): the dictionary writes
 * the German noun Schwester, saved as schwester, and a row called Schwester showed the word as Unknown on its page and
 * saved it a second time when a level was chosen there (25 Dec 2026). Where the dictionary's spelling differs from the
 * word only in what the word's key leaves out (a capital, Arabic vowel marks), the word is its own row. A word whose
 * level is kept under another word (`levelWord`) is on that word's row, before the dictionary form given in `lemmas`.
 */
export function rowKeys(words: readonly WordLevel[], lemmas: ReadonlyMap<string, string | null>, language: string, levelWord: (word: string) => string): RowKeys {
  const keys = new Map<string, string>();
  const asWritten = new Map<string, string>();
  for (const { word } of words) {
    const lemma = lemmas.get(word) ?? null;
    const own = levelWord(word);
    let key = own;
    if (own === word && lemma !== null && lemma !== word) key = sameWord(lemma, word, language) ? word : spellingKeyOf(lemma, language);
    if (key !== word) keys.set(word, key);
    // The row's own word says how it is written, before a form of it: arm, poor, is not Arm, though Arme is a form of that.
    if (lemma !== null && (key === word || !asWritten.has(key)) && sameWord(lemma, key, language)) asWritten.set(key, lemma);
  }
  for (const [key, written] of asWritten) if (written === key) asWritten.delete(key);
  return { keys, asWritten };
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
