/**
 * A word's sentences in the open book (vocab/occurrences.ts) for the peek and
 * the entry, read once per book, language, word splitting and word, and kept
 * while the book is open, so that reopening a peek shows them at once.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Book } from '../../../types';
import { findOccurrences, type BookOccurrences } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import type { WordGroup } from '../../../vocab/groups';

/** Per book: the read sentences of each word, by language, splitting and word. */
const kept = new WeakMap<Book, Map<string, BookOccurrences>>();

/** The sentences of the group's words in the book; null while they are read, or without a book. */
export function useOccurrences(book: Book | null, language: string, splitting: number, group: WordGroup): BookOccurrences | null {
  const key = `${language}\n${splitting}\n${group.key}\n${group.words.map((w) => w.word).join(' ')}`;
  const [found, setFound] = useState<BookOccurrences | null>(() => (book ? (kept.get(book)?.get(key) ?? null) : null));
  useEffect(() => {
    if (!book) return setFound(null);
    const cached = kept.get(book)?.get(key);
    if (cached) return setFound(cached);
    setFound(null);
    const controller = new AbortController();
    const members = new Set(group.words.map((w) => w.word));
    const matches = (word: string) => members.has(word) || standsFor(word, group.key, language);
    void findOccurrences({ book, language, splitting }, matches, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      const forBook = kept.get(book) ?? new Map<string, BookOccurrences>();
      forBook.set(key, result);
      kept.set(book, forBook);
      setFound(result);
    }, () => {
      // The book was closed while it was read: its sentences are no longer asked for.
    });
    return () => controller.abort();
  }, [book, key]);
  return found;
}
