/**
 * The open book's words and how often each occurs, read once per book, language and word splitting while the
 * reader is idle, for the footline's progress bar (story R2). A scan of another book, language or splitting
 * is stale and reads as none.
 */
import { effect, signal } from '@preact/signals';
import type { Book } from '../types';
import { scanBookWords } from '../vocab/book-scan';
import { reader } from './actions';
import { language, wordSplitting } from './state';

interface Scan {
  book: Book;
  language: string;
  splitting: number;
  words: ReadonlyMap<string, number>;
}

const scan = signal<Scan | null>(null);

/** The open book's words by key with their counts, or null while they are being read (or with no book open). */
export function openBookWords(): ReadonlyMap<string, number> | null {
  const done = scan.value;
  const book = reader.book.value;
  if (!done || !book || done.book !== book || done.language !== language.value || done.splitting !== wordSplitting.value.count) return null;
  return done.words;
}

/** How long after a book opens its words are read, so that its first page shows first. */
const SCAN_DELAY_MS = 1500;

effect(() => {
  const book = reader.book.value;
  const lang = language.value;
  const splitting = wordSplitting.value.count;
  if (!book) return;
  let live = true;
  const timer = setTimeout(() => {
    void scanBookWords(book, lang)
      .catch(() => new Map<string, number>())
      .then((words) => {
        if (live) scan.value = { book, language: lang, splitting, words };
      });
  }, SCAN_DELAY_MS);
  return () => {
    live = false;
    clearTimeout(timer);
  };
});
