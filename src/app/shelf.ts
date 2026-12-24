/**
 * The books on the shelf, as the start screen lists them: the last few books
 * opened, most recent first (see saveBook in vocab/db.ts). Read again after
 * every change to the shelf.
 */
import { computed, signal } from '@preact/signals';
import type { Book } from '../types';
import { setShelfLanguages, shelfBooks, shelfProgress, type ShelfBook } from '../vocab/db';
import { bookReading, storyEdgesOf, type BookReading } from './book-reading';
import { formatCount } from './format';
import { percentOf } from '../percent';
import { rememberedLanguage, textLengthsOf } from './state';
import { placeShare, storyChars, storyShare } from './story-share';
import type { Strip } from './chapter-strip';

export const shelf = signal<readonly ShelfBook[]>([]);

/** The book just taken off the shelf and where it was, so that its row can say "Removed" with Undo (MA4). */
export const removedFromShelf = signal<{ book: ShelfBook; index: number } | null>(null);

/**
 * The open book and the id it is kept under on the shelf, once it is kept. Not always its title and author: two
 * files with the same title are kept under two ids (story M5).
 */
export const openOnShelf = signal<{ book: Book; id: string } | null>(null);

/** Read the shelf again; a shelf that cannot be read shows as empty. */
export function refreshShelf(): void {
  shelfBooks().then(
    (books) => (shelf.value = withChosenLanguages(books)),
    () => (shelf.value = []),
  );
}

/**
 * The shelf with each book in the language the reader chose for it (hilight-book-languages), which wins over the
 * language the entry was kept in: the epub's tag when the reader changed the language after opening, as
 * earlier versions left it (R22 ruth-1, a French book tagged "en" put the start page in English). A stored entry
 * that differs is put right, so that what reads the shelf from storage agrees.
 */
function withChosenLanguages(books: readonly ShelfBook[]): ShelfBook[] {
  const chosen = new Map<string, string>();
  for (const book of books) {
    const language = chosenLanguage(book.id);
    if (language !== null && language !== book.language) chosen.set(book.id, language);
  }
  if (chosen.size === 0) return [...books];
  void setShelfLanguages(chosen).catch(() => {});
  return books.map((book) => (chosen.has(book.id) ? { ...book, language: chosen.get(book.id)! } : book));
}

/** The reader's choice for a shelf id: its title and author, or, for a second file of the same title, without its "\n2". */
function chosenLanguage(id: string): string | null {
  return rememberedLanguage(id) ?? (/\n\d+$/.test(id) ? rememberedLanguage(id.replace(/\n\d+$/, '')) : null);
}

/**
 * The shelf holds books in more than one language: each cover then says its language, so that the reader knows
 * HiLight will switch language on opening it (seam fix Q9). With one language, nothing is added.
 */
export const shelfOfLanguages = computed(() => new Set(shelf.value.map((book) => book.language)).size > 1);

/**
 * Whether a book is finished (story RK3), the one rule every place uses (the start page, the Recent books tiles, the
 * bottom bar): its story's last page came on screen by reading on, kept in its reading record, and it stays finished
 * when the reader goes back. A book whose record is from before that (legacy) is finished at 100% of `share`, rounded
 * down as every percentage is (percent.ts), so 99.5% is not finished.
 */
export function bookFinished(record: BookReading | undefined, share: number | null): boolean {
  if (record && !record.legacy) return record.finished === true;
  return share !== null && percentOf(share) >= 100;
}

/** Whether a shelf book is finished (bookFinished), from its record and the place kept. */
export function shelfFinished(book: ShelfBook): boolean {
  return bookFinished(bookReading.value[book.id], shelfShare(book) ?? shelfProgress(book));
}

/**
 * How far through a shelf book's story the reader is (0..1), counted as the open book's bottom bar counts it: from the
 * place kept, the book's measured text and its story's edges (story-share.ts). A book whose text was not measured on
 * this device says what was kept of its story when it was last read; null when that is not known either: never its
 * share of the whole file, front matter counted (12% on the start page, 10% in the book), nor a guess from the count of
 * its files (that said 51% where the text said 44%, and the number then went down as the reader read on, R21).
 */
export function shelfShare(book: ShelfBook): number | null {
  const lengths = textLengthsOf(book.id, book.sectionCount);
  const edges = storyEdgesOf(bookReading.value[book.id]);
  // How far through the whole text, as the open book counted it by its text when the place was kept (reader.ts,
  // textFraction), with the story's edges as they are now. The kept scroll is only a stand-in: rows the app draws
  // between the text take room on screen, and counted by the scroll one place read 25% here and 21% in the book (R23 nina-10).
  if (lengths && book.progress !== undefined) return storyShare(Math.min(1, Math.max(0, book.progress)), lengths, storyChars(lengths, edges));
  const share = lengths ? placeShare(lengths, book.sectionIndex, book.scrollFraction, edges) : null;
  if (share !== null) return share;
  // Kept at the last save, counted over the story.
  return book.story === undefined ? null : Math.min(1, Math.max(0, book.story));
}

/**
 * How far through a book's story, as every place says it: "15%", or "Under 1%" for a book begun but not yet 1% in
 * (R21 B, kasia-6: "0% read" after a whole first chapter of 29 read as nothing done). The start page adds "read", the
 * bottom bar "of the book"; the Recent books tile says it alone.
 */
export function readShareText(share: number): string {
  const percent = percentOf(share);
  return share > 0 && percent === 0 ? 'Under 1%' : `${formatCount(percent)}%`;
}

/**
 * How far through a shelf book's story the reader is: `live`, the open book's place now (storyProgress), when the book
 * is the one open, else the place kept (shelfShare). Both are counted by storyShare, so they agree.
 */
export function shelfReadShare(book: ShelfBook, live: number | null = null): number | null {
  return live ?? shelfShare(book);
}

/** "15% read", "Under 1% read" or "Finished", as the start page says it; null when how far is not known. */
export function shelfReadText(book: ShelfBook, live: number | null = null): string | null {
  if (shelfFinished(book)) return 'Finished';
  const share = shelfReadShare(book, live);
  return share === null ? null : `${readShareText(share)} read`;
}

/**
 * A shelf book's chapters as its strip (R21 B), those read filled, as kept when the book was last open; null for a
 * book of one chapter, or one whose chapters were not kept yet (the plain bar then shows how far).
 */
export function shelfStrip(book: ShelfBook): Strip | null {
  const record = bookReading.value[book.id];
  const chapters = record?.chapters ?? [];
  if (chapters.length < 2) return null;
  const done = new Set(record?.read);
  const finished = shelfFinished(book);
  return { chapters: chapters.length, read: new Set(chapters.flatMap((key, i) => (finished || done.has(key) ? [i] : []))), lit: null };
}

/** How many of a shelf book's chapters are read, one by one, whatever its place says; null before they are kept. */
export function chaptersRead(book: ShelfBook): { read: number; all: number } | null {
  const record = bookReading.value[book.id];
  const chapters = record?.chapters ?? [];
  const done = new Set(record?.read);
  return chapters.length < 2 ? null : { read: chapters.filter((key) => done.has(key)).length, all: chapters.length };
}

/**
 * What tells a shelf book apart from another copy with the same title and author (R22, graham-2: two editions of one
 * novel were two identical rows): its file's name when the names differ, else the day it was added; null when no other
 * copy shares its title.
 */
export function copyNote(book: ShelfBook, all: readonly ShelfBook[]): string | null {
  const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  const others = all.filter((other) => other.id !== book.id && same(other.title, book.title) && same(other.author, book.author));
  if (others.length === 0) return null;
  if (others.every((other) => other.name !== book.name)) return book.name.replace(/\.epub$/i, '');
  return book.firstOpenedAt === undefined ? null : `Added ${new Date(book.firstOpenedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
