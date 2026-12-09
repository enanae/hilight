/**
 * Vocabulary's read of the open book (book-scan.ts): the one read the app makes of the book while it is read
 * (book-words.ts), taken at once when it is done, else waited for; kept while the book, language and word splitting
 * stay the same.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import { bookReadNow, indexOfRead, scanBookIndex, type BookIndex } from '../../../vocab/book-scan';

/** One read of one book in one language with one word splitting; `index` is null while it runs. */
export interface Scan {
  book: Book;
  language: string;
  splitting: number;
  progress: number;
  index: BookIndex | null;
}

/** The read of `book` while the panel is open, or null: a read of another book or language, or made before an analyser was loaded or unloaded, is stale. */
export function useBookScan(open: boolean, book: Book | null, lang: string, splitting: number): Scan | null {
  const [scanState, setScan] = useState<Scan | null>(null);
  const isCurrent = (s: Scan | null): s is Scan => s?.book === book && s.language === lang && s.splitting === splitting;
  let scan = isCurrent(scanState) ? scanState : null;
  // Read already (the usual case): listed on the panel's first frame, with no "Reading through the book…" between.
  if (!scan && open && book) {
    const done = bookReadNow(book, lang, splitting);
    if (done) scan = { book, language: lang, splitting, progress: 1, index: indexOfRead(done) };
  }

  useEffect(() => {
    if (!open || !book || isCurrent(scanState)) return;
    if (scan) return setScan(scan);
    setScan({ book, language: lang, splitting, progress: 0, index: null });
    scanBookIndex(book, lang, (progress) => setScan((s) => (isCurrent(s) ? { ...s, progress } : s)), splitting)
      .catch((): BookIndex => ({ words: new Map(), sections: [], sentences: [] }))
      .then((found) => setScan((s) => (isCurrent(s) ? { ...s, index: found } : s)));
  }, [open, book, lang, splitting]);

  return scan;
}
