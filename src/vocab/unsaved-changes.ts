/**
 * Changes of level that the database has not taken yet, per language. Each change waits here until its write succeeds:
 * one that fails is reported, not thrown, and written again with the language's next change or when there is room.
 */
import { onRetrySaving, saveFailed, storedOnce } from '../storage';
import type { Level, StoredLevel, VocabRow, WordLevel } from '../types';
import { deleteWords, putWords, writeWords } from './db';

interface Options {
  /** Whether the language's stored words could not be read: nothing is written then, as that could undo stored words. */
  couldNotRead(language: string): boolean;
  /** The row to store for a word at this level. */
  rowOf(language: string, word: string, level: StoredLevel): VocabRow;
  /** These words' rows were stored or deleted. */
  onStored(language: string, words: string[]): void;
}

export interface UnsavedChanges {
  /** The words with a change that waits, and their new levels (0 deletes the word); undefined when the language never had one. */
  of(language: string): ReadonlyMap<string, Level> | undefined;
  /** Note changes to be stored with the language's next write. */
  remember(language: string, entries: readonly WordLevel[]): void;
  /** Write the language's changes: levels other than 0 are stored, 0 is deleted. */
  flush(language: string): Promise<void>;
}

export function createUnsavedChanges({ couldNotRead, rowOf, onStored }: Options): UnsavedChanges {
  const unsaved = new Map<string, Map<string, Level>>();

  function remember(language: string, entries: readonly WordLevel[]): void {
    let changes = unsaved.get(language);
    if (!changes) unsaved.set(language, (changes = new Map()));
    for (const { word, level } of entries) changes.set(word, level);
  }

  async function flush(language: string): Promise<void> {
    const changes = unsaved.get(language);
    if (!changes || changes.size === 0 || couldNotRead(language)) return;
    const batch = [...changes];
    const rows: VocabRow[] = [];
    const forgotten: string[] = [];
    for (const [word, level] of batch) {
      if (level === 0) forgotten.push(word);
      else rows.push(rowOf(language, word, level));
    }
    try {
      // A put and a delete together (a level moved to a dictionary form) are one transaction.
      if (rows.length > 0 && forgotten.length > 0) await writeWords(language, rows, forgotten);
      else await Promise.all([putWords(rows), deleteWords(language, forgotten)]);
    } catch (error) {
      console.error('[hilight] could not save words:', error);
      saveFailed('words', error);
      return;
    }
    // A word changed again during the write is left for the next one.
    for (const [word, level] of batch) if (changes.get(word) === level) changes.delete(word);
    onStored(language, batch.map(([word]) => word));
    storedOnce();
  }

  // Changes that waited for room are tried again (src/storage.ts), not only with the next change to their language.
  onRetrySaving(async () => {
    for (const language of unsaved.keys()) await flush(language);
    return [...unsaved].every(([language, waiting]) => waiting.size === 0 || couldNotRead(language));
  });

  return { of: (language) => unsaved.get(language), remember, flush };
}
