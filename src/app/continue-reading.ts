/**
 * Continue reading, from a place that lies over the page: back to the book open under it, or, over Home, on to the book
 * that Home's own button opens (last-book.ts). Null when there is no book to go on with.
 */
import { bookToContinue, nextBookIsDue } from './last-book';
import { openShelfBook } from './later-actions';
import { shelf } from './shelf';
import { language, learningChosenAt, modal, readingScreen } from './state';

export function continueReading(): (() => unknown) | null {
  if (readingScreen.value) return () => (modal.value = null);
  const books = shelf.value;
  const book = bookToContinue(books, language.value, learningChosenAt.value);
  if (book === null || nextBookIsDue(books, language.value, learningChosenAt.value)) return null;
  return () => {
    const opened = openShelfBook(book);
    modal.value = null;
    return opened;
  };
}
