/**
 * One free book per language, shipped with the app in public/starters/ so
 * that a new reader can start at once (plan D1), built by HiLight from openly
 * licensed stories (tools/starters/).
 * Each opens like a chosen file and then lives on the shelf like any book.
 */
import { fetchWordLists, openBookFile, openShelfBook } from './later-actions';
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
  /**
   * How many stories it holds of each reading level, from level 1, the easiest: the levels each story's page names, as
   * the site it comes from gives them. Its stories are in this order. Left out where the stories have no levels.
   */
  levels?: readonly number[];
  /** How many stories it holds, for a book of stories without levels. */
  stories?: number;
}

/** The levels of the 29 stories of Global Storybooks that most of the books hold. */
const GLOBAL_STORYBOOKS = [5, 10, 8, 4, 2];

/** The files in public/starters/; where each comes from is in SOURCES.md there. */
export const STARTER_BOOKS: readonly StarterBook[] = [
  { language: 'en', title: 'Stories from Global Storybooks', author: 'African Storybook', file: 'en.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'es', title: 'Cuentos de Global Storybooks', author: 'African Storybook', file: 'es.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'fr', title: 'Histoires de Global Storybooks', author: 'African Storybook', file: 'fr.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'de', title: 'Geschichten von Global Storybooks', author: 'African Storybook', file: 'de.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'it', title: 'Storie da Global Storybooks', author: 'African Storybook', file: 'it.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'pt', title: 'Histórias do Global Storybooks', author: 'African Storybook', file: 'pt.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'ja', title: 'アフリカのお話', author: 'アフリカの絵本', file: 'ja.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'zh', title: '非洲故事集', author: '非洲故事書', file: 'zh.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'ar', title: 'قصص من أفريقيا', author: 'كتب القصص الأفريقية', file: 'ar.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'uk', title: 'Історії з Африки', author: 'Африканська книга історій', file: 'uk.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'ru', title: 'Истории из Африки', author: 'Африканская книга историй', file: 'ru.epub', levels: [5, 8, 2, 1, 1] },
  { language: 'hi', title: 'अफ़्रीका की कहानियाँ', author: 'अफ़्रीकी कहानी पुस्तक', file: 'hi.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'vi', title: 'Truyện từ Global Storybooks', author: 'African Storybook', file: 'vi.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'tr', title: "Global Storybooks'tan Hikâyeler", author: 'African Storybook', file: 'tr.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'nl', title: 'Verhalen van Global Storybooks', author: 'African Storybook', file: 'nl.epub', levels: [5, 5] },
  { language: 'sv', title: 'Berättelser från Global Storybooks', author: 'African Storybook', file: 'sv.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'nb', title: 'Fortellinger fra Global Storybooks', author: 'African Storybook', file: 'nb.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'da', title: 'Fortællinger fra Global Storybooks', author: 'African Storybook', file: 'da.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'fi', title: 'Opiskelijan hetkiä', author: 'VIERKO 2 -hanke', file: 'fi.epub', stories: 21 },
  { language: 'pl', title: 'Opowiadania z Global Storybooks', author: 'African Storybook', file: 'pl.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'ko', title: '아프리카 이야기', author: '아프리카 그림책', file: 'ko.epub', levels: GLOBAL_STORYBOOKS },
  { language: 'th', title: 'นิทานจากหลายประเทศ', author: 'มูลนิธิเอเชีย', file: 'th.epub', levels: [8, 9, 8, 0, 3] },
  { language: 'id', title: 'Cerita dari Berbagai Negeri', author: 'The Asia Foundation', file: 'id.epub', levels: [9, 9, 7, 2, 2] },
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
  return STARTER_BOOKS.some((starter) => starter.file === book.name && storyCount(starter) !== null);
}

/** Whether the open book is a free book of short stories, by the title and author it gives itself. */
export function isOpenStoryCollection(book: { title: string; author: string }): boolean {
  return STARTER_BOOKS.some((starter) => starter.title === book.title && starter.author === book.author && storyCount(starter) !== null);
}

/** How many stories a free book holds, or null where it is not a book of stories. */
export function storyCount(starter: StarterBook): number | null {
  return starter.levels?.reduce((sum, count) => sum + count, 0) ?? starter.stories ?? null;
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
