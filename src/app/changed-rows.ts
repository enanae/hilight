/**
 * The rows of the list of words changed at once (R21 design A, ChangedList.tsx): the words a change gave level `to`,
 * each with the level it had before. A printed form whose level belongs to its dictionary form (a row the change only
 * cleared) is left out: the list names the words as the reader's lists do.
 */
import type { Level } from '../types';
import { vocabulary, type DatedWordLevel } from '../vocab/vocabulary';

export function changedRows(language: string, previous: readonly DatedWordLevel[], to: Level): { word: string; from: Level; to: Level }[] {
  return previous.filter(({ word, level }) => level !== to && vocabulary.levelWord(language, word) === word).map(({ word, level }) => ({ word, from: level, to }));
}
