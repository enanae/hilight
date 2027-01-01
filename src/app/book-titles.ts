/**
 * The titles readers give their books. A book's own title can be its file's name ("raton_perez_coloma"); the reader can
 * name it in the sheet "This book, as HiLight read it", and HiLight names it itself when the book has a better title
 * inside it. The book keeps its own title underneath, so that the words, places and languages kept for it (by bookKey)
 * stay with it; only what is shown changes.
 */
import { keptSetting, onceChosen } from '../kept-setting';
import { readStored } from '../storage';
import type { Book } from '../types';
import { titleInKey } from './book-key';
import { bookKey } from './state';

export const BOOK_TITLES_KEY = 'hilight-book-titles';

/** Characters a title found inside a book has at most; a longer heading is not a title. */
const MAX_FOUND_TITLE = 80;
/** Sections looked in for a book's own title. */
const TITLE_SECTIONS = 3;

function titlesIn(stored: string | null): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(stored ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].trim() !== ''));
  } catch {
    return {};
  }
}

/** What is stored now: a tab the browser has put to sleep hears of the other tabs' titles only once it is shown again. */
const storedTitles = (): Record<string, string> => titlesIn(readStored(BOOK_TITLES_KEY));

/** The titles given, by book key. */
const titles = keptSetting<Record<string, string>>(BOOK_TITLES_KEY, onceChosen({ read: titlesIn, write: (all) => JSON.stringify(all) }));

/** The title to show for a book: the one given to it, else its own. */
export const titleOf = (book: Pick<Book, 'title' | 'author'>): string => shownTitle(bookKey(book), book.title);

/** The same for what was kept with only the book's key, such as a session in the Reading log, and its own title then. */
export const shownTitle = (key: string | null, own: string): string => (key !== null && titles.value[key]) || own;

/** The same for a saved phrase, which keeps only the book's own title. */
export function titleNow(own: string): string {
  const key = Object.keys(titles.value).find((kept) => titleInKey(kept) === own.trim());
  return shownTitle(key ?? null, own);
}

/** Give a book a title to show; an empty one, or its own, takes the given one away. */
export function nameBook(book: Pick<Book, 'title' | 'author'>, title: string): void {
  const key = bookKey(book);
  if (key === null) return;
  // Read again first: another tab may have named another book since this one read the list.
  const { [key]: _, ...rest } = storedTitles();
  const named = title.replace(/\s+/gu, ' ').trim();
  titles.value = named && named !== book.title ? { ...rest, [key]: named } : rest;
}

/** Titles from a backup, by book key; undefined when none is left. */
export function cleanBookTitles(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const kept = Object.entries(value).filter((e): e is [string, string] => e[0] !== '' && typeof e[1] === 'string' && e[1].trim() !== '');
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** Restored titles replace this device's for the same book; the device's other titles stay. */
export function mergeBookTitles(restored: Record<string, string>): void {
  titles.value = { ...storedTitles(), ...restored };
}

/**
 * A book's title that is only its file's name: one word joined by underscores, or one word in small letters that the
 * file is named too. A file named after its book ("La maison au bout du quai.epub", "默读.epub") has a real title: such
 * a book was once named after its second chapter, the first heading that was not the file's name.
 */
export function looksLikeFileName(title: string, fileName: string): boolean {
  const label = title.trim();
  if (/\s/u.test(label)) return false;
  return /_/u.test(label) || (/^\p{Ll}/u.test(label) && isNameOf(label, fileName));
}

/** Whether the file is named exactly as `title`. */
const isNameOf = (title: string, fileName: string) => title.trim() === fileName.replace(/\.epub$/iu, '').trim();

/** The book's own title as printed on its title page (its first heading), when its label is only its file's name; else null. */
export async function titleInside(book: SectionsOf, fileName: string): Promise<string | null> {
  return looksLikeFileName(book.title, fileName) ? firstHeading(book, (heading) => !looksLikeFileName(heading, fileName)) : null;
}

/**
 * Takes away the title of a chapter that HiLight once gave a book whose file is named after it (see looksLikeFileName).
 * A title the reader wrote stays, as it is not that heading.
 */
export async function takeBackChapterTitle(book: SectionsOf & Pick<Book, 'author'>, fileName: string): Promise<void> {
  const given = titleOf(book);
  if (given === book.title || !isNameOf(book.title, fileName) || looksLikeFileName(book.title, fileName)) return;
  if (given === (await firstHeading(book, (heading) => !isNameOf(heading, fileName)))) nameBook(book, book.title);
}

type SectionsOf = Pick<Book, 'title' | 'sectionCount' | 'section'>;

/** The first heading of the book's first sections that is short enough for a title and that `isTitle` takes. */
async function firstHeading(book: SectionsOf, isTitle: (heading: string) => boolean): Promise<string | null> {
  const copy = document.implementation.createHTMLDocument('').createElement('div');
  for (let i = 0; i < Math.min(book.sectionCount, TITLE_SECTIONS); i++) {
    copy.innerHTML = (await book.section(i).catch(() => null))?.html ?? '';
    const heading = copy.querySelector('h1, h2, h3')?.textContent?.replace(/\s+/gu, ' ').trim();
    if (heading && heading.length <= MAX_FOUND_TITLE && isTitle(heading)) return heading;
  }
  return null;
}
