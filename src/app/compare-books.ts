/**
 * Covers compared with the book being read now (story PG6): for a book not yet started, whether it is easier for the
 * reader than the book they opened last and have not finished, like it, or harder, by how much of each text they know
 * (both counted the same way, "% known" of book-coverage.ts). Within LIKE_POINTS percentage points is "Like".
 *
 * A book's words are read lazily, one book at a time while the browser is idle: the start page never waits for them.
 * Their counts are kept on the device, so that a book is read once for this and not at every visit (six long novels
 * took 14 s of a slow phone's time each time, 22 Dec 2026). A book that cannot be read yet has no line.
 */
import { signal } from '@preact/signals';
import type { Book } from '../types';
import { saveStartPageWords, shelfBookFile, shelfProgress, startPageWords, type ShelfBook } from '../vocab/db';
import { bookKnownShare } from './known-share';
import { shelfFinished, shelfIdOf } from './shelf';
import { shownBook } from './what-is-open';
import { splittingCode } from './this-version';
import { whenIdle } from '../browser-turns';

export { LIKE_POINTS, compareShares, comparisonSaid, shortTitle, type Comparison } from '../vocab/compare-books';

/** The book being read now: the one opened last, in the language, that is not finished. */
export function currentBookOf(books: readonly ShelfBook[], language: string): ShelfBook | null {
  return books.find((b) => b.language === language && !shelfFinished(b)) ?? null;
}

/** A shelf book not started yet: nothing of it read. */
export function notStarted(book: ShelfBook): boolean {
  return !shelfFinished(book) && shelfProgress(book) === 0;
}

/**
 * Whether the start page is on screen. Its comparisons are worked out only then: hidden under an open book, it went on
 * reading other books through and counting them again after every mark (12 Dec, a phone kept busy while reading).
 */
export const comparisonsWanted = signal(false);

/** Each book's words by key with their counts, by an id ("shelf:<id>" or "starter:<file>"), once read. */
const words = signal<ReadonlyMap<string, ReadonlyMap<string, number>>>(new Map());

interface Wanted {
  id: string;
  load: () => Promise<Book | null>;
  language: string;
}

/** Books to read, in order; and the ids asked for so far, those that could not be read among them. */
const queue: Wanted[] = [];
const tried = new Set<string>();
let working = false;

/** The book's words, or null while they are read (asked for here, read while the browser is idle). */
export function wordsOf(id: string, language: string, load: () => Promise<Book | null>): ReadonlyMap<string, number> | null {
  const found = words.value.get(id);
  if (found) return found;
  if (!tried.has(id)) {
    tried.add(id);
    void find({ id, load, language });
  }
  return null;
}

/** A shelf book's counts are kept with the book, and go with it; a starter's under its own id. */
const keptUnder = (id: string): string => id.replace(/^shelf:/, '');

/** The counts kept on the device at once, or the book in the queue to be read. */
async function find(wanted: Wanted): Promise<void> {
  const kept = await startPageWords(keptUnder(wanted.id), wanted.language, splittingCode()).catch(() => null);
  if (kept) {
    show(wanted.id, kept);
    return;
  }
  queue.push(wanted);
  void work();
}

function show(id: string, counted: ReadonlyMap<string, number>): void {
  words.value = new Map([...words.value, [id, counted]]);
}

/** The start page left in the middle of a book: the rest of it is read once the page is back, not while the reader reads another. */
function untilWanted(): Promise<void> | null {
  if (comparisonsWanted.peek()) return null;
  return new Promise((resolve) => {
    const stop = comparisonsWanted.subscribe((wanted) => {
      if (!wanted) return;
      resolve();
      queueMicrotask(() => stop());
    });
  });
}

async function work(): Promise<void> {
  if (working) return;
  working = true;
  try {
    while (queue.length > 0) {
      await untilWanted();
      await whenIdle(2000, 200);
      const next = queue.shift()!;
      try {
        const book = await next.load();
        if (!book) continue;
        const { scanBookWords } = await import('../vocab/book-scan');
        const counted = await scanBookWords(book, next.language, undefined, untilWanted);
        show(next.id, counted);
        // No room: the book is read again at the next visit.
        await saveStartPageWords(keptUnder(next.id), next.language, counted, splittingCode()).catch(() => {});
      } catch {
        // A book that cannot be read has no line.
      }
    }
  } finally {
    working = false;
  }
}

/** The epub reader is fetched with the reading app, after the start page (main.tsx). */
async function openEpubLater(file: File): Promise<Book | null> {
  return (await import('../epub/epub')).openEpub(file);
}

/** A shelf book, read from the shelf's copy. */
export function shelfLoader(book: ShelfBook): () => Promise<Book | null> {
  return async () => {
    const file = await shelfBookFile(book.id);
    return file ? openEpubLater(new File([file], book.name, { type: file.type })) : null;
  };
}

/** A file fetched from the app (a starter book). */
export function urlLoader(url: string, name: string): () => Promise<Book | null> {
  return async () => {
    const response = await fetch(url);
    if (!response.ok) return null;
    return openEpubLater(new File([await response.arrayBuffer()], name, { type: 'application/epub+zip' }));
  };
}

/** The share of a book's text known now, 0..1, counted as the bottom bar counts it. */
export function shareKnown(counts: ReadonlyMap<string, number>, language: string): number {
  return bookKnownShare(counts, language);
}

/** book-words.ts, which reads the open book through the reader, once fetched. */
const bookWords = signal<typeof import('./book-words') | null>(null);

/** The current book's words: the open book's when it is the one, else read like any other. */
export function currentWords(book: ShelfBook): ReadonlyMap<string, number> | null {
  const open = shownBook.value;
  if (open && shelfIdOf(open) === book.id) {
    // The open book's counts need the reader's code: once it is here (it is, while a book is open), they are read from it.
    const counting = bookWords.value;
    if (!counting) {
      void import('./book-words').then((loaded) => (bookWords.value = loaded));
      return null;
    }
    const counted = counting.openBookWordsOf(open);
    if (counted) return counted;
  }
  return wordsOf(`shelf:${book.id}`, book.language, shelfLoader(book));
}
