/**
 * One free book per language, shipped with the app in public/starters/ so
 * that a new reader can start at once (plan D1), built by HiLight from openly
 * licensed stories (tools/starters/).
 * Each opens like a chosen file and then lives on the shelf like any book.
 */
import { fetchWordLists, openBookFile, openShelfBook } from './later-actions';
import { formatCount } from './format';
import { opening } from './opening';
import { descriptionOf, OFFERED } from '../languages/all';
import type { StarterBookFacts } from '../languages/shape';
import { shelf } from './shelf';
import { showError } from './state';

export interface StarterBook extends StarterBookFacts {
  /** A code from LANGUAGES. */
  language: string;
}

export const STARTER_BOOKS: readonly StarterBook[] = OFFERED.map(({ code, offered }) => ({ language: code, ...offered.starterBook }));

export function starterBook(language: string): StarterBook | null {
  return STARTER_BOOKS.find((book) => book.language === language) ?? null;
}

/** Project Gutenberg's code for a language, where it differs from the app's. */
const GUTENBERG_CODES: Record<string, string> = { nb: 'no' };

/** Project Gutenberg's list of free books in a language, or null where it has next to none. */
export function freeBooksUrl(language: string): string | null {
  if (descriptionOf(language)?.offered?.fewBooksOnGutenberg === 'yes') return null;
  return `https://www.gutenberg.org/browse/languages/${GUTENBERG_CODES[language] ?? language}`;
}

/** Whether a book on the shelf is a free book of short stories. */
export function isStoryCollection(book: { name: string }): boolean {
  return STARTER_BOOKS.some((starter) => starter.file === book.name && storyCount(starter) !== null);
}

/** Whether the open book is a free book of short stories, by the title and author it gives itself. */
export function isOpenStoryCollection(book: { title: string; author: string }): boolean {
  return STARTER_BOOKS.some((starter) => starter.title === book.title && starter.author === book.author && storyCount(starter) !== null);
}

/** The starter book that the open book is, by the title and author it gives itself, or null. */
export function starterThatIs(book: { title: string; author?: string }): StarterBook | null {
  return STARTER_BOOKS.find((starter) => starter.title === book.title && starter.author === book.author) ?? null;
}

/** How many stories a free book holds, or null where it is not a book of stories. */
export function storyCount(starter: StarterBook): number | null {
  return starter.levels?.reduce((sum, count) => sum + count, 0) ?? starter.stories ?? null;
}

/** How many of a collection's stories are read. */
export interface StoriesRead {
  read: number;
  all: number;
}

/** "4 of 29 stories read". */
export function storiesReadSaid({ read, all }: StoriesRead): string {
  return `${formatCount(read)} of ${formatCount(all)} stories read`;
}

/** The reading level that starts at the open book's nth story (counted from 0), or null when none starts there. */
export function levelStartingAt(book: { title: string; author?: string } | null, story: number): number | null {
  const levels = STARTER_BOOKS.find((starter) => starter.title === book?.title && starter.author === book?.author)?.levels ?? [];
  let first = 0;
  for (const [i, count] of levels.entries()) {
    if (count > 0 && story === first) return i + 1;
    first += count;
  }
  return null;
}

/** A starter book that could not be fetched (usually offline). */
export const STARTER_FAILED = 'Could not get this book. Check that you are online, then try again.';

/** Open a starter book: from the shelf when it is there (where it was left, also offline), else from the app's files. */
export async function openStarterBook(book: StarterBook): Promise<void> {
  const kept = shelf.value.find((entry) => entry.name === book.file);
  if (kept) return openShelfBook(kept);
  opening.value = { title: book.title, step: 'unpack', first: true };
  fetchWordLists(book.language);
  const file = await fetchStarter(book);
  if (!file) {
    opening.value = null;
    showError(STARTER_FAILED);
    return;
  }
  // Some of Gutenberg's files label the book by the language of its preface: the catalogue's language wins.
  await openBookFile(file, book.language, 'starter');
}

async function fetchStarter(book: StarterBook): Promise<File | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}starters/${book.file}`);
    if (!response.ok) return null;
    return new File([await response.arrayBuffer()], book.file, { type: 'application/epub+zip' });
  } catch {
    return null;
  }
}
