/** The language the reader chose for each book, kept in localStorage. */
import { readStored, writeStored } from '../storage';

const BOOK_LANGUAGES_KEY = 'hilight-book-languages';
const BOOK_LANGUAGES_MAX = 200;

interface BookLanguage {
  book: string;
  language: string;
}

/** Most recently used first. */
function storedBookLanguages(): BookLanguage[] {
  try {
    const parsed: unknown = JSON.parse(readStored(BOOK_LANGUAGES_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((e): e is BookLanguage => typeof e?.book === 'string' && typeof e?.language === 'string')
      : [];
  } catch {
    return [];
  }
}

/** The language the reader chose for a book, or null. */
export function rememberedLanguage(key: string): string | null {
  return storedBookLanguages().find((e) => e.book === key)?.language ?? null;
}

/** Remember a book's language and mark the book as the most recently used; the oldest beyond 200 are dropped. */
export function rememberBookLanguage(key: string, language: string): void {
  const rest = storedBookLanguages().filter((e) => e.book !== key);
  const entries = [{ book: key, language }, ...rest].slice(0, BOOK_LANGUAGES_MAX);
  writeStored(BOOK_LANGUAGES_KEY, JSON.stringify(entries));
}
