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

/** The files in public/starters/; where each comes from is in SOURCES.md there. */
export const STARTER_BOOKS: readonly StarterBook[] = [
  { language: 'en', title: "Alice's Adventures in Wonderland", author: 'Lewis Carroll', file: 'en.epub' },
  { language: 'es', title: 'Marianela', author: 'Benito Pérez Galdós', file: 'es.epub' },
  { language: 'fr', title: 'Lettres de mon moulin', author: 'Alphonse Daudet', file: 'fr.epub' },
  { language: 'de', title: 'Die Verwandlung', author: 'Franz Kafka', file: 'de.epub' },
  { language: 'it', title: 'Le avventure di Pinocchio', author: 'Carlo Collodi', file: 'it.epub' },
  { language: 'pt', title: 'Historias Sem Data', author: 'Machado de Assis', file: 'pt.epub' },
  { language: 'ja', title: '羅生門', author: '芥川龍之介', file: 'ja.epub' },
  { language: 'zh', title: '吶喊', author: '魯迅', file: 'zh.epub' },
  { language: 'nl', title: 'De kleine Johannes', author: 'Frederik van Eeden', file: 'nl.epub' },
  { language: 'sv', title: 'Bannlyst', author: 'Selma Lagerlöf', file: 'sv.epub' },
  { language: 'nb', title: 'Sult', author: 'Knut Hamsun', file: 'nb.epub' },
  { language: 'da', title: 'Excentriske Noveller', author: 'Herman Bang', file: 'da.epub' },
  { language: 'fi', title: 'Ensimmäiset novellit', author: 'Juhani Aho', file: 'fi.epub' },
  { language: 'pl', title: 'Sklepy cynamonowe', author: 'Bruno Schulz', file: 'pl.epub' },
];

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
  // Some of Gutenberg's files label the book by the language of its preface: the catalogue's language wins.
  await openBookFile(file, book.language);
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
