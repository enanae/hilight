/** How many practice cards are due now in a language, for the start screen. */
import { displayLevel, readerLevels } from '../levels/config';
import { phraseStore } from '../phrases/store';
import { dueWords } from '../practice/schedule';
import { practicePhrases } from '../practice/settings';
import { PHRASE_PRACTICE_KEY, records } from '../practice/store';
import { vocabulary } from '../vocab/vocabulary';
import { levels } from './state';

/**
 * The cards due now among the saved words being learned (the reader's levels
 * between unknown and known) and, unless Settings leaves them out, the saved
 * phrases: what Practice starts with when every level is picked. The language's
 * words and phrases must be loaded.
 */
export function dueCount(language: string, now: number = Date.now()): number {
  const config = levels.value;
  const learning = new Set(readerLevels(config).map((level) => level.id));
  const words = vocabulary
    .saved(language)
    .filter((saved) => learning.has(displayLevel(config, saved.level)))
    .map((saved) => saved.word);
  const phrases =
    practicePhrases.value === 'off'
      ? []
      : phraseStore
          .list(language)
          .filter((phrase) => learning.has(displayLevel(config, phrase.level)))
          .map((phrase) => phrase.id);
  return dueWords(words, records(language), now).length + dueWords(phrases, records(language, PHRASE_PRACTICE_KEY), now).length;
}
