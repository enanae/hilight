/**
 * The books on the shelf, as the start screen lists them: the last few books
 * opened, most recent first (see saveBook in vocab/db.ts). Read again after
 * every change to the shelf.
 */
import { computed, signal } from '@preact/signals';
import type { Book } from '../types';
import { shelfBooks, type ShelfBook } from '../vocab/db';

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
