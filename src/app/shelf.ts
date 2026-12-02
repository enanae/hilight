/**
 * The books on the shelf, as the start screen lists them: the last few books
 * opened, most recent first (see saveBook in vocab/db.ts). Read again after
 * every change to the shelf.
 */
import { signal } from '@preact/signals';
import { shelfBooks, type ShelfBook } from '../vocab/db';

export const shelf = signal<readonly ShelfBook[]>([]);

/** Read the shelf again; a shelf that cannot be read shows as empty. */
export function refreshShelf(): void {
  shelfBooks().then(
    (books) => (shelf.value = books),
    () => (shelf.value = []),
  );
}
