/**
 * A word's sentences in the open book (vocab/occurrences.ts) for the peek and
 * the entry, read once per book, language, word splitting and word, and kept
 * while the book is open, so that reopening a peek shows them at once.
 */
import type { Book } from '../../../types';
import { findOccurrences, type BookOccurrences } from '../../../vocab/occurrences';
import { standsFor } from '../../../vocab/stands-for';
import type { WordGroup } from '../../../vocab/groups';
import { useAnswer } from '../../use-answer';

/** Per book: the read sentences of each word, by language, splitting and word. */
const kept = new WeakMap<Book, Map<string, BookOccurrences>>();

/** The sentences of the group's words in the book; null while they are read, or without a book. */
export function useOccurrences(book: Book | null, language: string, splitting: number, group: WordGroup): BookOccurrences | null {
  const key = `${language}\n${splitting}\n${group.key}\n${group.words.map((w) => w.word).join(' ')}`;
  const known = book ? kept.get(book)?.get(key) : undefined;
  return useAnswer({ about: [book, key], known, isLong: true, ask: book ? (signal) => findAndKeep(book, language, splitting, group, key, signal) : null }) ?? null;
}

async function findAndKeep(book: Book, language: string, splitting: number, group: WordGroup, key: string, signal: AbortSignal): Promise<BookOccurrences | null> {
  const members = new Set(group.words.map((w) => w.word));
  const matches = (word: string) => members.has(word) || standsFor(word, group.key, language);
  // It fails when the book is closed meanwhile: its sentences are no longer asked for.
  const found = await findOccurrences({ book, language, splitting }, matches, signal).catch(() => null);
  if (!found || signal.aborted) return null;
  const forBook = kept.get(book) ?? new Map<string, BookOccurrences>();
  kept.set(book, forBook.set(key, found));
  return found;
}
