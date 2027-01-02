/**
 * Giving several chosen words one level, or ignoring them, in one step with one Undo (story VT8). A chosen row
 * stands for its dictionary form and every printed form listed under it.
 */
import type { Level, WordLevel } from '../types';
import { ignoreInEveryForm, stopIgnoringForms } from '../vocab/ignored-words';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import type { WordGroup } from '../vocab/groups';

/** The words a chosen row changes: its key and each of its forms, each once. */
export function wordsOfRows(rows: readonly WordGroup[]): string[] {
  return [...new Set(rows.flatMap((row) => [row.key, ...row.words.map((w) => w.word)]))];
}

/** Give every chosen row one level. Resolves to the Undo, which brings each word back unless it was changed since. */
export async function giveLevel(language: string, rows: readonly WordGroup[], level: Level): Promise<() => Promise<unknown>> {
  const entries: WordLevel[] = wordsOfRows(rows).map((word) => ({ word, level }));
  const previous = await vocabulary.set(language, entries);
  return undoSet(vocabulary, language, previous);
}

/**
 * Ignore every chosen row (none is ignored yet: ignored words are not listed). Each word keeps its level, as it does
 * when it is ignored in the word panel, so that Stop ignoring gives it back. Returns the Undo.
 */
export function ignoreRows(language: string, rows: readonly WordGroup[]): () => Promise<unknown> {
  const keys = rows.map((row) => row.key);
  ignoreInEveryForm(language, keys);
  return async () => stopIgnoringForms(language, keys);
}
