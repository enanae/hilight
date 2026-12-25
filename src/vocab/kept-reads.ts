/**
 * Where the reads of books (book-read.ts) are kept between visits, so that a book opened again is not read through
 * again: a million characters took 4 to 13 seconds of a phone's work at every opening (22 Dec 2026). Nothing is kept
 * until app/keep-book-reads.ts gives the place, since which book is on the shelf is the app's to know.
 */
import type { Book } from '../types';
import type { KeptBookRead } from './book-read';

export interface KeptReads {
  /** The book's read, when it was made in this language, with this word splitting (splitting-key.ts) and by a version of the app that splits text the same way. */
  find(book: Book, language: string, splitting: string): Promise<KeptBookRead | null>;
  /** Keep it in place of the one kept before: a book has one. */
  keep(book: Book, language: string, splitting: string, read: KeptBookRead): Promise<void>;
  drop(book: Book): Promise<void>;
}

const NOWHERE: KeptReads = { find: async () => null, keep: async () => {}, drop: async () => {} };

export const keptReads: KeptReads = { ...NOWHERE };

/** Keep reads here from now on; null: nowhere. */
export function keepReadsIn(place: KeptReads | null): void {
  Object.assign(keptReads, place ?? NOWHERE);
}
