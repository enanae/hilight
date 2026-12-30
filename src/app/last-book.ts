/**
 * Which book the reader had open last, and what follows from it: the book Continue reading opens, and the language the
 * start page is about. Every place that needs one of these asks here (Ane, 25 Dec 2026: a Finnish book was closed with
 * Home, and Continue reading opened a Chinese one, because the button and the list each had a rule of their own).
 *
 * The shelf is in the order the books were last open (shelfBooks in vocab/db.ts), so the last one is its first.
 */
import type { ShelfBook } from '../vocab/db';
import { notStarted } from './compare-books';
import { appLanguage } from './languages';
import { shelfFinished } from './shelf';

/** The book open last, when that was after the reader last picked a language under "I am learning" (`chosenAt`); else null. */
function lastSincePick(books: readonly ShelfBook[], chosenAt: number): ShelfBook | null {
  const [last] = books;
  return last && last.openedAt > chosenAt ? last : null;
}

/**
 * The book Continue reading opens: the one open last, read in or not. A language picked after that is the reader's newer
 * word (R22 hana-3): the last book in that language then, or null when there is none to go on with. When that book is
 * finished, the start page offers the next one instead of Continue reading (bookToGoOnWith).
 */
export function bookToContinue(books: readonly ShelfBook[], language: string, chosenAt: number): ShelfBook | null {
  const lastOf = (list: readonly ShelfBook[]) =>
    lastSincePick(list, chosenAt) ?? list.find((book) => appLanguage(book.language) === language || book.language === language) ?? null;
  // A pasted text read to its end is over in a minute: the reader goes on with the book they had open before it.
  return lastOf(books.filter((book) => !(book.pasted && shelfFinished(book)))) ?? lastOf(books);
}

/**
 * The book to go on with; null when there is none, or it is finished, and the next book is offered in its place. An
 * unfinished book further down the shelf is not opened instead: the reader did not leave off there (25 Dec 2026).
 */
export function bookToGoOnWith(books: readonly ShelfBook[], language: string, chosenAt: number): ShelfBook | null {
  const last = bookToContinue(books, language, chosenAt);
  return last !== null && shelfFinished(last) ? null : last;
}

/**
 * The language of the book open last, once the reader has read in it; null when there is none, none started, or the
 * reader picked a language after it. A book only opened leaves "I am learning" as it was (R16 T6, R17 F4).
 */
export function languageInProgress(books: readonly ShelfBook[], chosenAt = 0): string | null {
  const last = lastSincePick(books, chosenAt);
  return last && !notStarted(last) ? appLanguage(last.language) : null;
}
