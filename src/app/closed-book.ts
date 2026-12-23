/** What stops when the reader closes a book or opens another: the work that only the book just closed needed. */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Book } from '../types';
import { stopReading } from '../vocab/book-scan';
import { stopSplittingBook } from './analysers';

/** Follow the book shown, and stop reading and splitting each one once it is closed. Returns the stop. */
export function stopWorkOnClosedBooks(shown: ReadonlySignal<Book | null>): () => void {
  return effect(() => {
    const book = shown.value;
    if (!book) return;
    return () => {
      stopReading(book);
      stopSplittingBook();
    };
  });
}
