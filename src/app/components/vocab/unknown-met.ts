/** The unknown words the reader has met in a book, which Vocabulary's ⋯ offers to sort (story PG4). */
import { titleOf } from '../../book-titles';
import { displayLevel } from '../../../levels/config';
import { UNKNOWN, type Book } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { sittings } from '../../diary';
import { openSort } from '../../sort';
import { levels } from '../../state';

/** "Sort this book's unknown words", from Vocabulary's ⋯: Sort with the words met in this book that are still unknown. */
export function sortUnknown(book: Book, words: Set<string>): void {
  openSort(words, null, `This sort has only the unknown words you have seen in ${titleOf(book)}.`);
}

/** The words passed on screen in this book's sittings that are still unknown. */
export function unknownMetIn(lang: string, book: string): Set<string> {
  const config = levels.peek();
  const words = new Set<string>();
  for (const sitting of sittings.value) {
    if (sitting.language !== lang || sitting.book !== book) continue;
    for (const passed of sitting.passed ?? []) if (displayLevel(config, vocabulary.level(lang, passed.word)) === UNKNOWN) words.add(passed.word);
  }
  return words;
}
