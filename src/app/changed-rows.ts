/**
 * The rows of the list of words changed at once (R21 design A, ChangedList.tsx): the words a change gave level `to`,
 * each with the level it had before, counted as changedWords counts them (src/vocab/word-count.ts): a printed form
 * whose level belongs to its dictionary form (a row the change only cleared) is the same word, and names are left out.
 * So the message after a mark, its list and Recent changes say the same number.
 */
import type { Level } from '../types';
import type { DatedWordLevel } from '../vocab/vocabulary';
import { changedWords } from '../vocab/word-count';

export function changedRows(language: string, previous: readonly DatedWordLevel[], to: Level): { word: string; from: Level; to: Level }[] {
  return changedWords(
    language,
    previous.filter(({ level }) => level !== to),
  ).map(({ word, level }) => ({ word, from: level, to }));
}
