/**
 * How much the reader knows of each book in the shelf at the top of the page (RunningHead.tsx), counted as every other
 * figure is (known-share.ts). The open book's count is the live one; the others come from the word counts kept when
 * they were opened (book-words.ts), so no book is read for this.
 */
import type { Coverage } from '../vocab/coverage';
import { startPageWords, type ShelfBook } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';
import { openBookCoverage } from './book-coverage';
import { bookCoverageNow } from './known-share';
import { splittingCode } from './this-version';
import { useAnswer } from './use-answer';

/** The book's words in their levels: undefined while they are looked up, null when they have not been counted. */
export function useShelfCoverage(book: ShelfBook, isOpen: boolean): Coverage | null | undefined {
  const kept = useAnswer({ about: [book.id], ask: isOpen ? null : () => keptCoverage(book).catch(() => null) });
  const coverage = isOpen ? openBookCoverage() : kept;
  return coverage && coverage.total === 0 ? null : coverage;
}

async function keptCoverage(book: ShelfBook): Promise<Coverage | null> {
  const [words] = await Promise.all([startPageWords(book.id, book.language, splittingCode()), vocabulary.load(book.language)]);
  return words && bookCoverageNow(words, book.language);
}
