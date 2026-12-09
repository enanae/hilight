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

/** "15% read" or "Finished", as a shelf book's cover says it; null when how far is not known. */
export function shelfReadText(book: ShelfBook): string | null {
  if (shelfFinished(book)) return 'Finished';
  const share = shelfShare(book);
  return share === null ? null : `${formatCount(percentOf(share))}% read`;
}
