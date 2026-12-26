/** How much text each book's sections hold, kept in localStorage. */
import type { TextLengthStore } from '../reader/text-lengths';
import { readStored, writeStored } from '../storage';
import { bookKey } from './book-key';

const BOOK_TEXT_LENGTHS_KEY = 'hilight-book-text-lengths';
const BOOK_TEXT_LENGTHS_MAX = 200;

interface BookTextLengths {
  book: string;
  /** Characters of text per spine section; its length guards against another edition under the same key. */
  lengths: number[];
}

/** Most recently opened first. */
function storedTextLengths(): BookTextLengths[] {
  try {
    const parsed: unknown = JSON.parse(readStored(BOOK_TEXT_LENGTHS_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter(
          (e): e is BookTextLengths =>
            typeof e?.book === 'string' && Array.isArray(e?.lengths) && e.lengths.every((n: unknown) => Number.isInteger(n) && (n as number) >= 0),
        )
      : [];
  } catch {
    return [];
  }
}

/** The kept section lengths of the book kept under this key (bookKey), or null; a list for another edition (another section count) is ignored. */
export function textLengthsOf(key: string, sectionCount: number | undefined): number[] | null {
  const entry = storedTextLengths().find((e) => e.book === key);
  return entry && entry.lengths.length === sectionCount ? entry.lengths : null;
}

/** The reader's store for section lengths (see TextLengthStore): per book, up to 200 books. */
export const textLengthStore: TextLengthStore = {
  load(book) {
    const key = bookKey(book);
    return key === null ? null : textLengthsOf(key, book.sectionCount);
  },
  save(book, lengths) {
    const key = bookKey(book);
    if (key === null) return;
    const entries = [{ book: key, lengths }, ...storedTextLengths().filter((e) => e.book !== key)].slice(0, BOOK_TEXT_LENGTHS_MAX);
    // Not kept when there is no space: measured again next time.
    writeStored(BOOK_TEXT_LENGTHS_KEY, JSON.stringify(entries));
  },
};
