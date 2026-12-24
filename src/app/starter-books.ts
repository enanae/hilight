/**
 * One free book per language, shipped with the app in public/starters/ so
 * that a new reader can start at once (plan D1). Some files come from Project
 * Gutenberg, unchanged, with its licence inside; others are built by HiLight
 * from openly licensed stories (tools/starters/).
 * Each opens like a chosen file and then lives on the shelf like any book.
 */
import { openBookFile, openShelfBook } from './later-actions';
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
  /** How many stories it holds, ordered from the easiest to the hardest; left out where they are not ordered so. */
  stories?: number;
}

/** The files in public/starters/; where each comes from is in SOURCES.md there. */
export const STARTER_BOOKS: readonly StarterBook[] = [
  { language: 'en', title: 'Stories from Global Storybooks', author: 'African Storybook', file: 'en.epub', stories: 29 },
  { language: 'es', title: 'Cuentos de Global Storybooks', author: 'African Storybook', file: 'es.epub', stories: 29 },
  { language: 'fr', title: 'Histoires de Global Storybooks', author: 'African Storybook', file: 'fr.epub', stories: 29 },
  { language: 'de', title: 'Geschichten von Global Storybooks', author: 'African Storybook', file: 'de.epub', stories: 29 },
  { language: 'it', title: 'Storie da Global Storybooks', author: 'African Storybook', file: 'it.epub', stories: 29 },
  { language: 'pt', title: 'Histórias do Global Storybooks', author: 'African Storybook', file: 'pt.epub', stories: 29 },
  { language: 'ja', title: 'アフリカのお話', author: 'アフリカの絵本', file: 'ja.epub', stories: 29 },
  { language: 'zh', title: '非洲故事集', author: '非洲故事書', file: 'zh.epub', stories: 29 },
  { language: 'ar', title: 'قصص من أفريقيا', author: 'كتب القصص الأفريقية', file: 'ar.epub', stories: 29 },
  { language: 'uk', title: 'Історії з Африки', author: 'Африканська книга історій', file: 'uk.epub', stories: 29 },
  { language: 'ru', title: 'Истории из Африки', author: 'Африканская книга историй', file: 'ru.epub', stories: 17 },
  { language: 'hi', title: 'अफ़्रीका की कहानियाँ', author: 'अफ़्रीकी कहानी पुस्तक', file: 'hi.epub', stories: 29 },
  { language: 'vi', title: 'Truyện từ Global Storybooks', author: 'African Storybook', file: 'vi.epub', stories: 29 },
  { language: 'tr', title: "Global Storybooks'tan Hikâyeler", author: 'African Storybook', file: 'tr.epub', stories: 29 },
  { language: 'nl', title: 'Verhalen van Global Storybooks', author: 'African Storybook', file: 'nl.epub', stories: 10 },
  { language: 'sv', title: 'Berättelser från Global Storybooks', author: 'African Storybook', file: 'sv.epub', stories: 29 },
  { language: 'nb', title: 'Fortellinger fra Global Storybooks', author: 'African Storybook', file: 'nb.epub', stories: 29 },
  { language: 'da', title: 'Fortællinger fra Global Storybooks', author: 'African Storybook', file: 'da.epub', stories: 29 },
  { language: 'fi', title: 'Satukirja lapsille', author: 'Asbjørnsen og Moe', file: 'fi.epub' },
  { language: 'pl', title: 'Opowiadania z Global Storybooks', author: 'African Storybook', file: 'pl.epub', stories: 29 },
  { language: 'ko', title: '아프리카 이야기', author: '아프리카 그림책', file: 'ko.epub', stories: 29 },
  { language: 'th', title: 'นิทานจากหลายประเทศ', author: 'มูลนิธิเอเชีย', file: 'th.epub', stories: 28 },
  { language: 'id', title: 'Cerita dari Berbagai Negeri', author: 'The Asia Foundation', file: 'id.epub', stories: 29 },
];

export function starterBook(language: string): StarterBook | null {
  return STARTER_BOOKS.find((book) => book.language === language) ?? null;
}

/** Project Gutenberg's code for a language, where it differs from the app's. */
const GUTENBERG_CODES: Record<string, string> = { nb: 'no' };

/**
 * Languages Project Gutenberg has next to no books in (counted 17 Dec 2026: Korean 2, Arabic 1, none in Hindi, Thai,
 * Vietnamese or Turkish; Indonesian since 24 Dec 2026): the start page offers no link there, rather than one to an empty list (promise D-069).
 */
const FEW_ON_GUTENBERG: ReadonlySet<string> = new Set(['ko', 'ar', 'hi', 'th', 'vi', 'tr', 'id', 'uk']);

/** Project Gutenberg's list of free books in a language, or null where it has next to none. */
export function freeBooksUrl(language: string): string | null {
  if (FEW_ON_GUTENBERG.has(language)) return null;
  return `https://www.gutenberg.org/browse/languages/${GUTENBERG_CODES[language] ?? language}`;
}

/** Whether a book on the shelf is a free book of short stories. */
export function isStoryCollection(book: { name: string }): boolean {
  return STARTER_BOOKS.some((starter) => starter.file === book.name && starter.stories !== undefined);
}

/** A starter book that could not be fetched (usually offline). */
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
