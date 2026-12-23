/** Reading a whole book: the open book's one read, shared by all that ask about its words, and a closed book's word counts. */
import { searchFold } from '../text/word-key';
import { asideFromTheBook } from '../text/analysers/aside';
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, wordKey } from '../text/tokenizer';
import type { Book } from '../types';
import { whenIdle } from '../browser-turns';
import { slicePauses } from '../reader/slices';
import { splittingKey } from '../text/splitting-key';
import { BookRead } from './book-read';
import { keptReads } from './kept-reads';

/**
 * Every distinct word of the book, by its key (dictionary form when the
 * language has an analyser, else normalised printed form), and how often it
 * occurs. Names and grammar words (see isVocabulary) are left out. Sections that fail to load are skipped. For a book
 * that is not open: a language pack gives the words it knows and is not set to work on the book (asideFromTheBook).
 */
export async function scanBookWords(
  book: Book,
  language: string,
  onProgress?: (fraction: number) => void,
  /** Waited for between paragraphs: for a read that rests while nobody needs it. */
  whileNotNeeded: () => Promise<void> | null = () => null,
): Promise<Map<string, number>> {
  const words = new Map<string, number>();
  // Read while the reader reads: a few milliseconds at a time (a whole book in one go held a phone for seconds).
  const pause = slicePauses();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      for (const token of asideFromTheBook(() => tokenizeBlock(block, language))) {
        if (!isVocabulary(token)) continue;
        const word = wordKey(token, language);
        words.set(word, (words.get(word) ?? 0) + 1);
      }
      await (whileNotNeeded() ?? pause());
    }
    onProgress?.((i + 1) / book.sectionCount);
  }
  return words;
}

/**
 * A book in the language it is read in, with the word splitting in use (state.ts bookSplitting): what every question
 * about its words is asked of, so that all of them share its one read (readBook).
 */
export interface BookText {
  book: Book;
  language: string;
  splitting: number;
}

interface Reading {
  whole: Promise<BookRead>;
  /** The read once done, for those who can use it at once. */
  done: BookRead | null;
  progress: number;
  listeners: Set<(fraction: number) => void>;
  /** The read as far as it has come, to tell whether a block the language pack split again is the book's (bookHoldsBlock). */
  soFar: BookRead;
  /** How the text was split into words when the read started (splitting-key.ts). */
  key: string | null;
}

/** Per book and language: its one read, for the word splitting it was made with (a read made before an analyser loaded is stale). */
const readings = new WeakMap<Book, Map<string, { splitting: number; reading: Reading }>>();

const readingOf = ({ book, language, splitting }: BookText): Reading | null => {
  const kept = readings.get(book)?.get(language);
  return kept?.splitting === splitting ? kept.reading : null;
};

/**
 * The book as one read gives it (book-read.ts), read once per book, language and word splitting and shared: the
 * footline's counts (book-words.ts), Vocabulary, Sort, a word's sentences, a phrase's places and Practice's examples
 * all use the same read, so the book is split into words once, not once for each (edge paths, situations finding 4).
 * The browser gets the main thread back every few milliseconds (slicePauses), so that a read never holds a frame for
 * long, even in a long chapter. A book read before is not read through at all: its read is kept on the device
 * (kept-reads.ts) and taken back as long as its text is still split the same way. A section that can't be read is
 * tried once more, then left empty and named in
 * BookRead.unread. A read overtaken by a newer word splitting stops, and gives what the newer one gives; one of a book
 * closed meanwhile (stopReading) stops and is rejected.
 */
export function readBook(text: BookText, onProgress?: (fraction: number) => void): Promise<BookRead> {
  const reading = readingOf(text) ?? startReading(text);
  if (onProgress && !reading.done) {
    if (reading.progress > 0) onProgress(reading.progress);
    reading.listeners.add(onProgress);
  }
  return reading.whole;
}

/** The book is closed: its read stops where it is, and what is done of it is let go. */
export function stopReading(book: Book): void {
  readings.delete(book);
}

function startReading(text: BookText): Reading {
  const { book, language, splitting } = text;
  const ofBook = readings.get(book) ?? new Map<string, { splitting: number; reading: Reading }>();
  readings.set(book, ofBook);
  const key = splittingKey(language);
  // Asked to read again though the key is the same: something changed that the key does not tell, so the kept read is not trusted.
  const changedUntold = ofBook.get(language)?.reading.key === key;
  const empty = new BookRead(language);
  const reading: Reading = { whole: Promise.resolve(empty), done: null, progress: 0, listeners: new Set(), soFar: empty, key };
  ofBook.set(language, { splitting, reading });
  reading.whole = changedUntold ? readAfresh(text, reading) : takeBackOrRead(text, reading);
  reading.whole.catch(() => readingOf(text) === reading && ofBook.delete(language));
  return reading;
}

/** The read kept on the device when it was made with the same word splitting, else a read of the whole book, kept in its turn. */
async function takeBackOrRead(text: BookText, reading: Reading): Promise<BookRead> {
  const { book, language } = text;
  const kept = reading.key === null ? null : await keptReads.find(book, language, reading.key).catch(() => null);
  const newer = newerRead(text, reading);
  if (newer) return newer;
  if (kept && splittingKey(language) === reading.key) return finish(reading, new BookRead(language, kept));
  return readAndKeep(text, reading);
}

/** A read of the whole book whatever is kept of it, which is not to be used again: dropped before the reading starts. */
async function readAfresh(text: BookText, reading: Reading): Promise<BookRead> {
  await keptReads.drop(text.book).catch(() => {});
  return readAndKeep(text, reading);
}

async function readAndKeep(text: BookText, reading: Reading): Promise<BookRead> {
  const read = await readThrough(text, reading);
  if (reading.done === read) void whenIdle().then(() => keep(text, reading, read));
  return read;
}

/**
 * Keep a read for the next opening: only one of the whole book, with no word guessed, whose splitting did not change
 * while it was made.
 */
async function keep(text: BookText, { key }: Reading, read: BookRead): Promise<void> {
  const { book, language } = text;
  if (key === null || !read.settled || read.unread.size > 0 || readingOf(text)?.done !== read || splittingKey(language) !== key) return;
  await keptReads.keep(book, language, key, read.toKeep()).catch(() => {});
}

function finish(reading: Reading, read: BookRead): BookRead {
  reading.soFar = read;
  reading.done = read;
  reading.progress = 1;
  for (const listener of reading.listeners) listener(1);
  reading.listeners.clear();
  return read;
}

async function readThrough(text: BookText, reading: Reading): Promise<BookRead> {
  const { book } = text;
  const read = reading.soFar;
  const pause = slicePauses();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await blocksOf(book, i);
    if (!blocks) read.unread.add(i);
    const section = read.startSection();
    for (const block of blocks ?? []) {
      section.add(block);
      await pause();
      const newer = newerRead(text, reading);
      if (newer) return newer;
    }
    section.end();
    if (i + 1 === book.sectionCount) break;
    reading.progress = (i + 1) / book.sectionCount;
    for (const listener of reading.listeners) listener(reading.progress);
  }
  return finish(reading, read);
}

/**
 * What the read of the book's newest word splitting gives, when it is not this one: this one stops, and those who
 * listened to it hear of the newer. Throws when the book was closed.
 */
function newerRead({ book, language }: BookText, reading: Reading): Promise<BookRead> | null {
  const newest = readings.get(book)?.get(language);
  if (!newest) throw new DOMException('The book was closed while it was read', 'AbortError');
  return newest.reading !== reading ? joinRead({ book, language, splitting: newest.splitting }, reading.listeners) : null;
}

/** The newer read, which those who listened to the overtaken one hear of from now on. */
function joinRead(text: BookText, listeners: Iterable<(fraction: number) => void>): Promise<BookRead> {
  const newer = readBook(text);
  for (const listener of listeners) void readBook(text, listener);
  return newer;
}

/** A section's blocks of text, asked for once more when they can't be read; null when they can't be the second time either. */
function blocksOf(book: Book, section: number): Promise<string[] | null> {
  return book
    .textBlocks(section)
    .catch(() => book.textBlocks(section))
    .catch(() => null);
}

/**
 * Whether any of these texts is a block of the book, as read so far (with any white space run made one space, as the
 * language packs keep them). A text that is not changes none of the book's words: a section read later is read with
 * the new splitting anyway. False before the book is read.
 */
export function bookHoldsBlock(book: Book, texts: readonly string[]): boolean {
  const reads = [...(readings.get(book)?.values() ?? [])].map(({ reading }) => reading.soFar);
  return texts.some((text) => reads.some((read) => read.holdsBlock(text) || read.holdsBlock(text.replace(/\s+/g, ' ').trim())));
}

/** The book's read, if it is done; null while it runs or before it started. */
export function bookReadNow(text: BookText): BookRead | null {
  return readingOf(text)?.done ?? null;
}

/**
 * The words met in the book's sentences that hold the text (story VT5), by key. Found by the search fold (case,
 * accents on Latin letters, Arabic vowel marks set aside, see src/text/word-key.ts); a language written without spaces is matched inside words too, as every language is.
 */
export function wordsInSentencesWith(read: BookRead, query: string): Set<string> {
  const found = new Set<string>();
  const wanted = searchFold(query, read.language);
  if (wanted) for (const section of read.sections) section.addWordsBeside(wanted, found);
  return found;
}
