/**
 * The open book's words and how often each occurs, read once per book, language and word splitting while the
 * reader is idle, for the footline's progress bar (story R2) and the end of the book (story Q14). A scan of another
 * book, language or splitting is stale and reads as none.
 */
import { effect, signal, untracked } from '@preact/signals';
import { displayLevel } from '../levels/config';
import { UNKNOWN, type Book } from '../types';
import { indexOfRead, readBook } from '../vocab/book-scan';
import { bookCoverage, knownShare } from '../vocab/coverage';
import { saveBookStart, type BookStart } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';
import { reader } from './actions';
import { offPath } from './level-order';
import { openOnShelf, refreshShelf, shelf } from './shelf';
import { language, levels, wordSplitting } from './state';

interface Scan {
  book: Book;
  language: string;
  splitting: number;
  words: ReadonlyMap<string, number>;
}

const scan = signal<Scan | null>(null);

/** The open book's words by key with their counts, or null while they are being read (or with no book open). */
export function openBookWords(): ReadonlyMap<string, number> | null {
  watch();
  const done = scan.value;
  const book = reader.book.value;
  if (!done || !book || done.book !== book || done.language !== language.value || done.splitting !== wordSplitting.value.count) return null;
  return done.words;
}

/** How long after a book opens its words are read, so that its first page shows first. */
const SCAN_DELAY_MS = 1500;

/**
 * Books are read from the first time their words are asked for (the footline asks as soon as a book is shown), not
 * when this module loads: the reader it watches is made by actions.ts, which loads this module on the way.
 */
let watching = false;
function watch(): void {
  if (watching) return;
  watching = true;
  effect(readOpenBook);
  effect(keepBookStart);
}

function readOpenBook(): (() => void) | undefined {
  const book = reader.book.value;
  const lang = language.value;
  const splitting = wordSplitting.value.count;
  if (!book) return;
  let live = true;
  const timer = setTimeout(() => {
    // The one read of the book, shared with Vocabulary and Sort: made here while the reader reads, it is ready when they open.
    void readBook(book, lang, splitting)
      .then((sections) => indexOfRead(sections).words, () => new Map<string, number>())
      .then((words) => {
        if (live) scan.value = { book, language: lang, splitting, words };
      });
  }, SCAN_DELAY_MS);
  return () => {
    live = false;
    clearTimeout(timer);
  };
}

/** What the reader knows of a book, from its words: the share of its running words known, and how many of its different words have a level. */
export function bookStart(words: ReadonlyMap<string, number>, lang: string): BookStart {
  const config = levels.peek();
  const levelOf = (word: string) => vocabulary.level(lang, word);
  const marked = [...words.keys()].filter((word) => displayLevel(config, levelOf(word)) !== UNKNOWN).length;
  return { known: knownShare(bookCoverage(words, levelOf, config, offPath.peek())), marked };
}

/** What the reader knew of the open book when they first opened it (story Q14), or null when that was not kept. */
export function openBookStart(): BookStart | null {
  const book = reader.book.value;
  const kept = openOnShelf.value;
  if (!book || kept?.book !== book) return null;
  return shelf.value.find((b) => b.id === kept.id)?.start ?? null;
}

/**
 * At a book's first opening, once its words are read, what the reader knew of it is kept, for the end of the book
 * (story Q14). A book that was on the shelf before this was kept has no start.
 */
function keepBookStart(): void {
  const words = openBookWords();
  const book = reader.book.value;
  const lang = language.value;
  if (!words || !book) return;
  const kept = openOnShelf.value;
  const id = kept?.book === book ? kept.id : null;
  const entry = shelf.value.find((b) => b.id === id);
  if (!id || !entry || entry.firstOpenedAt === undefined || entry.start !== undefined) return;
  void saveBookStart(id, untracked(() => bookStart(words, lang))).then((kept) => kept && refreshShelf(), () => {});
}
