/**
 * Putting words back as they were before a change: the one way every undo sets levels (a toast's Undo, Undo in
 * Recent changes, a sitting's marks undone, a restore stopped halfway). Each row gets its earlier level and its
 * earlier date (none when `changed` is absent), on the very row given. An undo is not a change the reader made: a
 * word set back does not become today's change, in the word list or in the next backup, where "the newer change wins"
 * (R22, stefan-1).
 */
import type { Level } from '../types';

/** A level to put back, with the date it was set (none: not known). */
export interface EarlierLevel {
  word: string;
  level: Level;
  changed?: number;
}

/** The part of the vocabulary (vocabulary.ts) that putBack needs. */
export interface SetsLevels<T> {
  set(language: string, entries: EarlierLevel[], options: { exact: boolean; dated: true }): Promise<T[]>;
}

/**
 * Put each word back to its earlier level and date. Returns what set() returns: the rows that changed. `byWord`: the
 * words are as the reader saw them (a printed form), and each level goes to the word it belongs to, as set() does
 * without `exact`; by default each goes on the very row given.
 */
export function putBack<T>(vocab: SetsLevels<T>, language: string, previous: readonly EarlierLevel[], { byWord = false } = {}): Promise<T[]> {
  return previous.length > 0 ? vocab.set(language, [...previous], { exact: !byWord, dated: true }) : Promise.resolve([]);
}
