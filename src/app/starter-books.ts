/**
 * One public-domain book per language, shipped with the app in
 * public/starters/ so that a new reader can start at once (plan D1). Most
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
  { language: 'en', title: 'A Collection of Beatrix Potter Stories', author: 'Beatrix Potter', file: 'en.epub' },
  { language: 'es', title: 'Ratón Pérez', author: 'Luis Coloma', file: 'es.epub' },
  { language: 'fr', title: 'Contes et légendes', author: 'H. A. Guerber', file: 'fr.epub' },
  { language: 'de', title: 'Märchen und Erzählungen für Anfänger', author: 'H. A. Guerber', file: 'de.epub' },
  { language: 'it', title: 'Lezioni e racconti per i bambini', author: 'Ida Baccini', file: 'it.epub' },
  { language: 'pt', title: 'Contos para a infância', author: 'Guerra Junqueiro (ed.)', file: 'pt.epub' },
  { language: 'ja', title: '羅生門', author: '芥川龍之介', file: 'ja.epub' },
  { language: 'zh', title: '非洲故事集', author: 'African Storybook', file: 'zh.epub' },
  { language: 'nl', title: 'Dubbele Twee', author: 'Jacob van der Klei', file: 'nl.epub' },
  { language: 'sv', title: 'Helena Nybloms sagor', author: 'Helena Nyblom', file: 'sv.epub' },
  { language: 'nb', title: 'Fortellinger fra Global Storybooks', author: 'African Storybook', file: 'nb.epub' },
  { language: 'da', title: 'Fra Mindebo: Jyske Folkeæventyr', author: 'Evald Tang Kristensen', file: 'da.epub' },
  { language: 'fi', title: 'Satukirja lapsille', author: 'Asbjørnsen og Moe', file: 'fi.epub' },
  { language: 'pl', title: 'Sklepy cynamonowe', author: 'Bruno Schulz', file: 'pl.epub' },
  { language: 'ko', title: '방정환 동화', author: '방정환', file: 'ko.epub' },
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
