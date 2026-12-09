/**
 * The books on the shelf, as the start screen lists them: the last few books
 * opened, most recent first (see saveBook in vocab/db.ts). Read again after
 * every change to the shelf.
 */
import { computed, signal } from '@preact/signals';
import type { Book } from '../types';
import { shelfBooks, shelfProgress, type ShelfBook } from '../vocab/db';
import { bookReading, storyEdgesOf } from './book-reading';
import { formatCount } from './format';
import { percentOf } from './percent';
import { textLengthsOf } from './state';
import { placeShare } from './story-share';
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
    (books) => (shelf.value = books),
    () => (shelf.value = []),
  );
}

/**
 * The shelf holds books in more than one language: each cover then says its language, so that the reader knows
 * HiLight will switch language on opening it (seam fix Q9). With one language, nothing is added.
 */
export const shelfOfLanguages = computed(() => new Set(shelf.value.map((book) => book.language)).size > 1);

/**
 * Whether a shelf book is finished (story RK3): its story's last page came on screen by reading on. A book not read
 * since that was kept says what it said before, Finished at 100% of its place.
 */
export function shelfFinished(book: ShelfBook): boolean {
  const record = bookReading.value[book.id];
  if (record && !record.legacy) return record.finished === true;
  return Math.round(shelfProgress(book) * 100) >= 100;
}

/**
 * How far through a shelf book's story the reader is (0..1), counted as the open book's bottom bar counts it: from the
 * place kept, the book's measured text and its story's edges (story-share.ts). A book whose text was not measured on
 * this device says what was kept when it was last read; null when that is not known either. Never a guess from the
 * count of its files: that said 51% where the text said 44%, and the number then went down as the reader read on (R21).
 */
export function shelfShare(book: ShelfBook): number | null {
  const lengths = textLengthsOf(book.id, book.sectionCount);
  const edges = storyEdgesOf(bookReading.value[book.id]);
  const share = lengths ? placeShare(lengths, book.sectionIndex, book.scrollFraction, edges) : null;
  if (share !== null) return share;
  // Kept at the last save; a book last read before the story's edges were kept has its share of the whole text.
  const kept = book.story ?? book.progress;
  return kept === undefined ? null : Math.min(1, Math.max(0, kept));
}

/**
 * "15% read" or "Finished", as a shelf book's cover says it; null when how far is not known. A book begun but not yet
 * 1% in says "Under 1% read" (R21 B, kasia-6: "0% read" after a whole first chapter of 29 read as nothing done).
 */
export function shelfReadText(book: ShelfBook): string | null {
  if (shelfFinished(book)) return 'Finished';
  const share = shelfShare(book);
  if (share === null) return null;
  return share > 0 && percentOf(share) === 0 ? 'Under 1% read' : `${formatCount(percentOf(share))}% read`;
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
