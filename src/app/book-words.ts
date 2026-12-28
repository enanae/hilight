/**
 * The open book's words and how often each occurs, read once per book, language and word splitting while the reader is
 * idle, for the footline's progress bar and the end of the book. A scan of another book, language or splitting is stale
 * and reads as none.
 */
import { computed, effect, signal, untracked } from '@preact/signals';
import { displayLevel } from '../levels/config';
import { UNKNOWN, type Book } from '../types';
import { readBook } from '../vocab/book-scan';
import { saveBookStart, saveBookWords, type BookStart } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';
import { reader } from './book-reader';
import { bookKnownShare } from './known-share';
import { prepareAhead } from './prepare-ahead';
import { refreshShelf, shelf, shelfIdOf } from './shelf';
import { analyserDownloaded, analyserStates, bookSplitting, language, levels, shownBookSplitting } from './state';
import { sittings } from './diary';
import { levelsThen } from '../diary/then-levels';
import { mostlyNames, namesOfBook, printedBothWays, setBookNames, type CapitalCounts } from '../text/book-names';
import { commonWords } from '../phrases/grammar-words';
import { ordinaryWord } from './ordinary-word';
import { capitalisesNouns } from '../languages/writing';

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
  if (!done || !book || done.book !== book || done.language !== language.value || done.splitting !== bookSplitting.value) return null;
  return done.words;
}

/** The words of `book` when it is the book open in the reader, else null (compare-books.ts). */
export function openBookWordsOf(book: Book): ReadonlyMap<string, number> | null {
  return reader.book.value === book ? openBookWords() : null;
}

/** How long after a book opens its words are read, so that its first page shows first. */
const SCAN_DELAY_MS = 1500;

/**
 * Books are read from the first time their words are asked for (the footline asks as soon as a book is shown), not
 * when this module loads: the reader it watches is made by actions.ts, which loads this module on the way.
 */
let watching = false;
/**
 * Start reading every book opened (reading-part.ts): its words are read and its start kept at its first opening
 * whatever screen asks first.
 */
export function watchOpenBook(): void {
  watch();
}

function watch(): void {
  if (watching) return;
  watching = true;
  effect(readOpenBook);
  effect(keepBookStart);
}

/**
 * Whether the language's pack is starting from this device, or splitting this book: the book is read once that is done,
 * not also before, with word splits that are thrown away. While a pack is downloaded, which can take minutes, the book
 * is read as the browser splits it.
 */
const packIsBusy = computed(() => {
  const lang = language.value;
  const starting = analyserStates.value[lang]?.kind === 'loading' && analyserDownloaded.value[lang] === true;
  return starting || shownBookSplitting.value?.language === lang;
});

/** The book whose names are kept now. */
let bookOfNames: Book | null = null;

function readOpenBook(): (() => void) | undefined {
  const book = reader.book.value;
  const lang = language.value;
  const splitting = bookSplitting.value;
  // The last book's names are not this one's (text/book-names.ts): none until this book is read. Split anew, as after
  // Ignore, a book keeps its names until it has been read again: the next word ignored may begin a sentence too.
  if (book !== bookOfNames) setBookNames(null, null);
  if (!book || packIsBusy.value) return;
  let live = true;
  const read = (): Promise<void> =>
    // The one read of the book, shared with Vocabulary and Sort: made here while the reader reads, it is ready when they open.
    readBook({ book, language: lang, splitting })
      .then((read) => {
        if (live) {
          keepNames(lang, read.capitals);
          bookOfNames = book;
        }
        return read.words;
      }, () => new Map<string, number>())
      .then((words) => {
        if (!live) return;
        scan.value = { book, language: lang, splitting, words };
        keepWordCounts(book, lang, words);
      });
  const giveUp = prepareAhead('words of the book', read, { afterMs: SCAN_DELAY_MS });
  return () => {
    live = false;
    giveUp();
  };
}

function keepNames(lang: string, capitals: CapitalCounts): void {
  const ordinary = ordinaryForNames(lang);
  setBookNames(lang, { names: namesOfBook(capitals, ordinary), mostly: mostlyNames(capitals, lang, ordinary), bothWays: printedBothWays(capitals) });
}

/**
 * Which lower-case words are never one of the book's names: the language's common words (I, Monsieur), and in a
 * language that writes every noun with a capital (German), any word its lists know (Haus).
 */
function ordinaryForNames(lang: string): (key: string) => boolean {
  if (capitalisesNouns(lang)) return (key) => ordinaryWord(lang, key);
  return commonWords(lang);
}

/** A shelf book's word counts are kept, so that Practice can order the reader's words by their books with none open. */
function keepWordCounts(book: Book, lang: string, words: ReadonlyMap<string, number>): void {
  const id = untracked(() => shelfIdOf(book));
  if (id === null || words.size === 0) return;
  void saveBookWords(id, lang, words).catch(() => {});
}

/**
 * What the reader knows of a book, from its words: the share of its running words known, and how many of its different
 * words have a level. With `since` (the book's first opening), each word at the level it had then, rebuilt from the
 * diary (then-levels.ts): so that a start kept once the words are read, after a first round of Sort or a first mark,
 * still says what the reader knew before it ("26% when you began" for a reader who began with nothing).
 */
export function bookStart(words: ReadonlyMap<string, number>, lang: string, since: number | null = null): BookStart {
  const config = levels.peek();
  const today = (word: string) => vocabulary.level(lang, word);
  const then = since === null ? null : levelsThen(sittings.peek(), lang, since, words.keys(), today);
  const levelOf = then ? (word: string) => then.get(word) ?? today(word) : today;
  const marked = [...words.keys()].filter((word) => displayLevel(config, levelOf(word)) !== UNKNOWN).length;
  return { known: bookKnownShare(words, lang, levelOf), marked };
}

/**
 * What the reader knew of the open book when they first opened it, with that day (null for a book kept before the day
 * was), for "40% on 4 October"; null when the start was not kept.
 */
export function openBookBegan(): { start: BookStart; at: number | null } | null {
  const id = shelfIdOf(reader.book.value);
  const entry = shelf.value.find((b) => b.id === id);
  return entry?.start ? { start: entry.start, at: entry.firstOpenedAt ?? null } : null;
}

/**
 * At a book's first opening, once its words are read, what the reader knew of it is kept, for the end of the book. A
 * book that was on the shelf before this was kept has no start.
 */
function keepBookStart(): void {
  const words = openBookWords();
  const book = reader.book.value;
  const lang = language.value;
  if (!words || !book) return;
  const id = shelfIdOf(book);
  const entry = shelf.value.find((b) => b.id === id);
  if (!id || !entry || entry.firstOpenedAt === undefined || entry.start !== undefined) return;
  void saveBookStart(id, untracked(() => bookStart(words, lang, entry.firstOpenedAt ?? null))).then((kept) => kept && refreshShelf(), () => {});
}
