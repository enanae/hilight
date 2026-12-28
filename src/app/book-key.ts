/** The name a book's own settings and place are kept under. */
import type { Book } from '../types';

/** Identifies a book by title and author; null for a book without a title, which is not remembered. */
export function bookKey(book: Pick<Book, 'title' | 'author'>): string | null {
  const title = book.title.trim();
  return title ? `${title}\n${book.author.trim()}` : null;
}

/** The title in a book's key. */
export const titleInKey = (key: string): string => key.split('\n')[0]!;
