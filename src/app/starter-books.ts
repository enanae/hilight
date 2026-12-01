/**
 * One public-domain book per language, shipped with the app in
 * public/starters/ so that a new reader can start at once (plan D1). The
 * files come from Project Gutenberg, unchanged, with its licence inside.
 * Each opens like a chosen file and then lives on the shelf like any book.
 */
import { openBookFile, openShelfBook } from './actions';
import { opening } from './opening';
import { shelf } from './shelf';
import { showError } from './state';

export interface StarterBook {
  /** A code from LANGUAGES. */
  language: string;
  /** The title as the book gives it, in its own language. */
  title: string;
  author: string;
  /** The file's name in public/starters/. */
  file: string;
}

/** Filled from the files in public/starters/ (see starters.json there). */
export const STARTER_BOOKS: readonly StarterBook[] = [];

export function starterBook(language: string): StarterBook | null {
  return STARTER_BOOKS.find((book) => book.language === language) ?? null;
}

/** Project Gutenberg's code for a language, where it differs from the app's. */
const GUTENBERG_CODES: Record<string, string> = { nb: 'no' };

/** Project Gutenberg's list of free books in a language. */
export function freeBooksUrl(language: string): string {
  return `https://www.gutenberg.org/browse/languages/${GUTENBERG_CODES[language] ?? language}`;
}

/** Placeholder text, for the writer: a starter book that could not be fetched (usually offline). */
export const STARTER_FAILED = 'Could not get this book. Check that you are online, then try again.';

/** Open a starter book: from the shelf when it is there (where it was left, also offline), else from the app's files. */
export async function openStarterBook(book: StarterBook): Promise<void> {
  const kept = shelf.value.find((entry) => entry.name === book.file);
  if (kept) return openShelfBook(kept);
  opening.value = { title: book.title, step: 'unpack', first: true };
  const file = await fetchStarter(book);
  if (!file) {
    opening.value = null;
    showError(STARTER_FAILED);
    return;
  }
  await openBookFile(file);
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
