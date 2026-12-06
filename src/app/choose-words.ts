/**
 * Giving several chosen words one level, or ignoring them, in one step with one Undo (story VT8). A chosen row
 * stands for its dictionary form and every printed form listed under it.
 */
import type { Level, WordLevel } from '../types';
import { isNotForMe, setNotForMe } from '../vocab/not-for-me';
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
 * Ignore every chosen row, as the sorting pile does: each key leaves the levels (set back to unknown) and is kept
 * among the ignored words. Resolves to the Undo, which puts back the levels and the ignored words as they were.
 */
export async function ignoreRows(language: string, rows: readonly WordGroup[]): Promise<() => Promise<unknown>> {
  const keys = rows.map((row) => row.key);
  const wasIgnored = keys.filter((key) => isNotForMe(language, key));
  setNotForMe(language, keys, true);
  const previous = await vocabulary.set(language, wordsOfRows(rows).map((word) => ({ word, level: 0 as const })));
  const undoLevels = undoSet(vocabulary, language, previous);
  return async () => {
    setNotForMe(language, keys.filter((key) => !wasIgnored.includes(key)), false);
    await undoLevels();
  };
}
