/**
 * Which way a book made in vertical text is read (story V4): down the columns, right to left, as it was made, or
 * across in horizontal lines. Chosen in the Text sheet for each book; a book nobody chose for follows how it was made.
 * Kept by the book's title and author, as its language is (state.ts, bookKey), for the books opened last.
 */
import { keptSetting } from '../kept-setting';
import type { Book } from '../types';
import { bookKey } from './state';

export const BOOK_DIRECTIONS_KEY = 'hilight-book-directions';
/** How many books' choices are kept: the most recently chosen. */
export const BOOK_DIRECTIONS_MAX = 200;

export type Direction = 'down' | 'across';
/** The key of a book without a title: its choice holds for every such book. */
const UNTITLED = '\u0000untitled';
const isDirection = (value: unknown): value is Direction => value === 'down' || value === 'across';

/** The choices well formed and at most BOOK_DIRECTIONS_MAX of them, the last chosen last; undefined when there are none. */
export function cleanDirections(value: unknown): Record<string, Direction> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const entries = Object.entries(value).filter((entry): entry is [string, Direction] => entry[0] !== '' && isDirection(entry[1]));
  return entries.length ? Object.fromEntries(entries.slice(-BOOK_DIRECTIONS_MAX)) : undefined;
}

function read(stored: string | null): Record<string, Direction> {
  try {
    return cleanDirections(JSON.parse(stored ?? '{}')) ?? {};
  } catch {
    return {};
  }
}

/** Each book's choice, by bookKey. */
export const bookDirections = keptSetting(BOOK_DIRECTIONS_KEY, {
  read,
  write: (choices) => (Object.keys(choices).length > 0 ? JSON.stringify(choices) : null),
});

/** How the book is read now: the reader's choice for it, else how it was made. */
export function directionOf(book: Pick<Book, 'title' | 'author' | 'vertical'>): Direction {
  const chosen = bookDirections.value[bookKey(book) ?? UNTITLED];
  return chosen ?? (book.vertical === true ? 'down' : 'across');
}

/** The reader chose a way for this book: kept last, so that the oldest choices go first. */
export function chooseDirection(book: Pick<Book, 'title' | 'author'>, direction: Direction): void {
  const key = bookKey(book) ?? UNTITLED;
  const rest = Object.fromEntries(Object.entries(bookDirections.value).filter(([k]) => k !== key));
  bookDirections.value = cleanDirections({ ...rest, [key]: direction }) ?? {};
}

/** Restored from a backup: the file's choices join this device's, the file's winning for a book both chose for. */
export function mergeDirections(value: unknown): void {
  const restored = cleanDirections(value);
  if (restored) bookDirections.value = cleanDirections({ ...bookDirections.value, ...restored }) ?? {};
}
