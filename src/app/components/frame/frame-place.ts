/**
 * Where a place opens (round E, Frame A, locked 6 Dec 2026). On a computer with a book open, every place (Contents,
 * Vocabulary, Practice, Sort, Settings, Help, the Diary) opens in a column beside the book: Contents over the corner with the
 * book's name, the others over ⋯ (column-side.css). The footline's button, where ⋯ was, is its Close. Anywhere else (a phone, or no book open) a place is a page of the
 * frame that ends in its own Close row.
 */
import { signal } from '@preact/signals';
import { shownBook } from '../../state';
import { useMediaQuery } from '../../use-media';
import { COMPUTER_SCREEN } from '../../../screen-size';

/** A computer's screen: wider than a phone held either way (the vocabulary panel's line, vocab-layout.css). */
export const COLUMN_QUERY = COMPUTER_SCREEN;

/**
 * Whether the screen is a computer's now, so that a place stands beside the book instead of covering it. Every rule
 * that depends on that asks here: Open in book and a jump from Contents once had a width each of their own, and on a
 * phone held on its side the book moved behind a page that stayed open over it (25 Dec 2026).
 */
export function wideScreen(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(COLUMN_QUERY).matches;
}

/** Whether a place opened now goes in the column beside the book. */
export function opensInColumn(): boolean {
  return shownBook.value !== null && wideScreen();
}

/** The same, followed while the window changes. */
export function useInColumn(): boolean {
  return useMediaQuery(COLUMN_QUERY) && shownBook.value !== null;
}

/** The dialog place (Settings, Help, the Diary, Practice, Sort) open in the column now, by its title; null when none. */
export const columnPlace = signal<string | null>(null);

/** Set while a place's own content has no main button and its Close is the one way on (practice's end, CF9 + round B). */
export const frameCloseIsMain = signal(false);
