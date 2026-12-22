/** Reading a whole book: the open book's one read, shared by all that ask about its words, and a closed book's word counts. */
import { searchFold } from '../text/word-key';
import { tokenizeBlock } from '../text/book-text';
import { isVocabulary, wordKey } from '../text/tokenizer';
import type { Book } from '../types';
import { slicePauses } from '../reader/slices';
import { BookRead } from './book-read';

/**
 * Every distinct word of the book, by its key (dictionary form when the
 * language has an analyser, else normalised printed form), and how often it
 * occurs. Names and grammar words (see isVocabulary) are left out. Sections that fail to load are skipped.
 */
export async function scanBookWords(
  book: Book,
  language: string,
  onProgress?: (fraction: number) => void,
): Promise<Map<string, number>> {
  const words = new Map<string, number>();
  // Read while the reader reads: a few milliseconds at a time (a whole book in one go held a phone for seconds).
  const pause = slicePauses();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      for (const token of tokenizeBlock(block, language)) {
        if (!isVocabulary(token)) continue;
        const word = wordKey(token, language);
        words.set(word, (words.get(word) ?? 0) + 1);
      }
      await pause();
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
  /** The blocks of text read so far, to tell whether a block the language pack split again is the book's (bookHoldsBlock). */
  blocks: Set<string>;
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
 * long, even in a long chapter. A section that can't be read is tried once more, then left empty and named in
 * BookRead.unread. A read overtaken by a newer word splitting stops, and gives what the newer one gives.
 */
export function readBook(text: BookText, onProgress?: (fraction: number) => void): Promise<BookRead> {
  const { book, language, splitting } = text;
  let reading = readingOf(text);
  if (!reading) {
    const ofBook = readings.get(book) ?? new Map<string, { splitting: number; reading: Reading }>();
    readings.set(book, ofBook);
    const started: Reading = { whole: Promise.resolve(new BookRead(language)), done: null, progress: 0, listeners: new Set(), blocks: new Set() };
    ofBook.set(language, { splitting, reading: started });
    started.whole = readThrough(text, started);
    started.whole.catch(() => readingOf(text) === started && ofBook.delete(language));
    reading = started;
  }
  if (onProgress && !reading.done) {
    if (reading.progress > 0) onProgress(reading.progress);
    reading.listeners.add(onProgress);
  }
  return reading.whole;
}

async function readThrough({ book, language }: BookText, reading: Reading): Promise<BookRead> {
  const read = new BookRead(language);
  const pause = slicePauses();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await blocksOf(book, i);
    if (!blocks) read.unread.add(i);
    const section = read.startSection();
    for (const block of blocks ?? []) {
      reading.blocks.add(block);
      section.add(block);
      await pause();
      const newest = readings.get(book)?.get(language);
      if (newest && newest.reading !== reading) {
        const { splitting } = newest;
        return joinRead({ book, language, splitting }, reading.listeners);
      }
    }
    section.end();
    reading.progress = (i + 1) / book.sectionCount;
    for (const listener of reading.listeners) listener(reading.progress);
  }
  reading.done = read;
  reading.listeners.clear();
  return read;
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
  const readers = [...(readings.get(book)?.values() ?? [])];
  return texts.some((text) => readers.some(({ reading: { blocks } }) => blocks.has(text) || blocks.has(text.replace(/\s+/g, ' ').trim())));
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
