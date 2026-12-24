/**
 * What a book on the shelf is called where its language pack's splits are kept (text/analysers/kept-splits.ts), known
 * without reading the book. It holds the shelf's id and the length of the file, and the code that takes the text out of
 * the file and splits it: a file or version of HiLight that may give another text has another name.
 */
import type { Book } from '../types';
import { reader } from './book-reader';
import { splittingCode } from './this-version';

/** A book's file as the shelf keeps it. */
export interface ShelfFile {
  id: string;
  bytes: number;
}

const files = new WeakMap<Book, ShelfFile>();

/** `book` was opened from this file of the shelf, or its file was put there. */
export function noteShelfFile(book: Book, file: ShelfFile): void {
  files.set(book, file);
}

/** The name of a book on the shelf; null when it is not there (yet). `pack`: which language pack splits it. */
export function keptBookName(book: Book | null, pack: string): string | null {
  const file = book && files.get(book);
  return file ? [splittingCode(), pack, file.id, file.bytes].join('\n') : null;
}

/** The book whose pack is made ready before its page is drawn; the page may still show the one before. */
let arriving: Book | null = null;

/** Do `work`, which readies the language pack for `book`, with that book as the one named. */
export async function namedAs(book: Book, work: () => Promise<unknown>): Promise<void> {
  arriving = book;
  try {
    await work();
  } finally {
    if (arriving === book) arriving = null;
  }
}

/** The name of the book shown now, whenever it is asked for: a book just opened gets one once it is on the shelf. */
export function namingShownBook(pack: () => string): () => string | null {
  const book = arriving ?? reader.book.peek();
  return () => keptBookName(book, pack());
}
