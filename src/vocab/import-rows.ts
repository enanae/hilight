/** The rows of a backup or an export file are added to the saved words. */
import { saveFailed } from '../storage';
import { isStoredLevel, type Level, type VocabChange, type VocabRow } from '../types';
import { putWords } from './db';
import type { Consolidate } from './join-forms';
import type { OtherTabs } from './other-tabs';
import type { WordReader } from './read-words';
import { withWordKeys } from './same-word';
import type { UnsavedChanges } from './unsaved-changes';
import type { Vocabulary } from './vocabulary';
import { howOfRow } from './word-hows';
import { changedOf, levelsBefore, type WordsInMemory } from './words-in-memory';

interface Needs {
  /** A level's place in the reader's order. */
  rank(level: Level): number;
  memory: WordsInMemory;
  unsaved: UnsavedChanges;
  otherTabs: OtherTabs;
  reader: WordReader;
  consolidate: Consolidate;
  notify(change: VocabChange): void;
}

function isVocabRow(value: unknown): value is VocabRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.language === 'string' && typeof row.word === 'string' && isStoredLevel(row.level);
}

/** An export file's rows by language: each valid row with its level, date and `how`, the rest left out. */
function validRowsByLanguage(rows: readonly unknown[]): Map<string, VocabRow[]> {
  const byLanguage = new Map<string, VocabRow[]>();
  for (const row of rows) {
    if (!isVocabRow(row)) continue;
    const changed = changedOf(row);
    const how = howOfRow(row);
    const clean: VocabRow = { language: row.language, word: row.word, level: row.level, ...(changed !== undefined && { changed }), ...(how !== undefined && { how }) };
    const group = byLanguage.get(row.language);
    if (group) group.push(clean);
    else byLanguage.set(row.language, [clean]);
  }
  return byLanguage;
}

export function createImport({ rank, memory, unsaved, otherTabs, reader, consolidate, notify }: Needs): Vocabulary['importRows'] {
  const { loaded, unread, hows, datesOf, apply } = memory;
  const { remember, flush } = unsaved;
  const { wordsOf, readInFlight } = reader;

  return async function importRows(rows, how) {
    if (!Array.isArray(rows)) throw new Error('Expected an array of rows');
    let stored = 0;
    for (const [language, rowsAsGiven] of validRowsByLanguage(rows)) {
      // An older file, or a device that saved both, may have "don’t" and "don't", or Arabic كَتَبَ and كتب: one word, under its key.
      const languageRows: VocabRow[] = withWordKeys(rowsAsGiven, language, rank).map((row) => ({ language, ...row }));
      const entries = languageRows.map(({ word, level }) => ({ word, level }));
      const known = datesOf(language);
      // A read in flight would otherwise miss the rows written below.
      await readInFlight(language);
      hows.imported(language, languageRows, rowsAsGiven, unread.has(language) ? undefined : loaded.get(language), how);
      // What the rows had here before, with their dates, when the language is in memory (the count of words changed since the last backup reads it).
      const here = loaded.get(language);
      const before = here && levelsBefore(languageRows.map(({ word }) => [word, { before: here.get(word) ?? 0 }] as const), known);
      for (const row of languageRows) if (row.changed !== undefined) known.set(row.word, row.changed);
      if (loaded.has(language)) {
        apply(await wordsOf(language), entries);
        remember(language, entries);
        await flush(language);
      } else {
        try {
          await putWords(languageRows);
          otherTabs.tell(language, languageRows.map((row) => row.word));
        } catch (error) {
          console.error('[hilight] could not save imported words:', error);
          saveFailed('words', error);
          // Held in memory on top of the language's stored words, and written with its next change.
          apply(await wordsOf(language), entries);
          remember(language, entries);
        }
      }
      stored += rowsAsGiven.length;
      notify(before ? { language, entries, before, imported: true } : { language, entries, imported: true });
      // Imported rows of printed forms whose dictionary form is known move to it, as at loading.
      const words = loaded.get(language);
      const tidied = words && !unread.has(language) ? consolidate(language, words, entries.map((e) => e.word), new Set()) : null;
      if (tidied) {
        await flush(language);
        notify({ language, ...tidied });
      }
    }
    return stored;
  };
}
