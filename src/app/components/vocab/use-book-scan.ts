/**
 * Vocabulary's read of the open book (book-scan.ts): the one read the app makes of the book while it is read
 * (book-words.ts), taken at once when it is done, else waited for; kept while the book, language and word splitting
 * stay the same.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import { BookRead } from '../../../vocab/book-read';
import { bookReadNow, readBook } from '../../../vocab/book-scan';

/** One read of one book in one language with one word splitting; `index` is null while it runs. */
export interface Scan {
  book: Book;
  language: string;
  splitting: number;
  progress: number;
  index: BookRead | null;
}

/** The read of `book` while the panel is open, or null: a read of another book or language, or made before an analyser was loaded or unloaded, is stale. */
export function useBookScan(open: boolean, book: Book | null, lang: string, splitting: number): Scan | null {
  const [scanState, setScan] = useState<Scan | null>(null);
  const isCurrent = (s: Scan | null): s is Scan => s?.book === book && s.language === lang && s.splitting === splitting;
  let scan = isCurrent(scanState) ? scanState : null;
  // Read already (the usual case): listed on the panel's first frame, with no "Listing the words in the book…" between.
  // Else under way from that frame on: it said for a moment that the book has no words (30 Dec 2026).
  if (!scan && open && book) scan = { book, language: lang, splitting, progress: 0, index: bookReadNow({ book, language: lang, splitting }) };

  useEffect(() => {
    if (!open || !book || isCurrent(scanState)) return;
    setScan(scan);
    if (scan?.index) return;
    readBook({ book, language: lang, splitting }, (progress) => setScan((s) => (isCurrent(s) ? { ...s, progress } : s)))
      .catch(() => new BookRead(lang))
      .then((found) => setScan((s) => (isCurrent(s) ? { ...s, index: found } : s)));
  }, [open, book, lang, splitting]);

  return scan;
}
