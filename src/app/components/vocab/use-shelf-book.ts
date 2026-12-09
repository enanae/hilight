/**
 * The book a word page finds its sentences in when no book is open (R21, hana-11 and priya-17): Vocabulary opened from
 * the start page said "Open a book to see this word in its sentences" while the book was on the device. The book of
 * that language opened last on this device's shelf is read (not opened in the reader), once, and kept while the page
 * may ask again.
 */
import { useEffect, useState } from 'preact/hooks';
import { openEpub } from '../../../epub/epub';
import { shelfBookFile, type ShelfBook } from '../../../vocab/db';
import { shelf } from '../../shelf';
import type { Book } from '../../../types';

export interface ShelfRead {
  entry: ShelfBook;
  /** The book, or null while it is read; also null when its file could not be read. */
  book: Book | null;
  /** Still being read. */
  reading: boolean;
}

/** The last book read, by its shelf id: reading a book again for every word page would take seconds each time. */
let last: { id: string; book: Promise<Book | null> } | null = null;

function readShelfBook(id: string): Promise<Book | null> {
  if (last?.id !== id) {
    const book = shelfBookFile(id)
      .then((file) => (file ? openEpub(file) : null))
      .catch(() => null);
    last = { id, book };
  }
  return last.book;
}

/** The book of `language` opened last on the shelf, read while `wanted`; null when there is none, or not wanted. */
export function useShelfBook(wanted: boolean, language: string): ShelfRead | null {
  const entry = wanted ? (shelf.value.find((book) => book.language === language) ?? null) : null;
  const [read, setRead] = useState<{ id: string; book: Book | null } | null>(null);
  useEffect(() => {
    if (!entry) return;
    let current = true;
    void readShelfBook(entry.id).then((book) => {
      if (current) setRead({ id: entry.id, book });
    });
    return () => {
      current = false;
    };
  }, [entry?.id]);
  if (!entry) return null;
  const done = read?.id === entry.id;
  return { entry, book: done ? read.book : null, reading: !done };
}
