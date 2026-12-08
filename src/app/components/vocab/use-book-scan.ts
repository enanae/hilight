/** Vocabulary's read of the open book (book-scan.ts): started when the panel opens, kept while the book, language and word splitting stay the same. */
import { useEffect, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import { scanBookIndex, type BookIndex } from '../../../vocab/book-scan';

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
  const scan = scanState?.book === book && scanState.language === lang && scanState.splitting === splitting ? scanState : null;

  useEffect(() => {
    if (!open || !book || scan) return;
    const isCurrent = (s: Scan | null): s is Scan => s?.book === book && s.language === lang && s.splitting === splitting;
    setScan({ book, language: lang, splitting, progress: 0, index: null });
    scanBookIndex(book, lang, (progress) => setScan((s) => (isCurrent(s) ? { ...s, progress } : s)))
      .catch((): BookIndex => ({ words: new Map(), sections: [], sentences: [] }))
      .then((found) => setScan((s) => (isCurrent(s) ? { ...s, index: found } : s)));
  }, [open, book, lang, splitting]);

  return scan;
}
