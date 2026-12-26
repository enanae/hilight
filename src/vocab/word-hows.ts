/**
 * How HiLight gave a saved word its level, kept on the word's own row (`how`, promises B-011 and N-vocab-12): when the
 * reader turned the page, with the rest of a chapter, or from a backup. Vocabulary's filters and the word page's line
 * read it (marked-by.ts). Before, they read it from Changes alone, which are kept for 30 days, so a word HiLight marked
 * became a word "you marked" a month later, by itself.
 *
 * - A change HiLight keeps in Changes (changes.ts, recordChange) marks the words it gave a level with its kind.
 * - Any other change of the word's level (the reader's, an undo, a restore, forms joined) takes the `how` away: the
 *   word is then read from Changes, as every word was before (a word the reader set since, or that no kept change
 *   marked, is the reader's). So a row the reader set looks as it always did.
 *
 * Rows without `how` load as they always did, and a version that does not know the field reads a row with it the same.
 */
import type { Level, VocabRow, WordHow } from '../types';

const HOWS: readonly WordHow[] = ['read-past', 'rest-of-chapter', 'copy'];

export function isWordHow(value: unknown): value is WordHow {
  return typeof value === 'string' && (HOWS as readonly string[]).includes(value);
}

/** The row's `how`, when it holds a sound one. */
export function howOfRow(row: { how?: unknown }): WordHow | undefined {
  return isWordHow(row.how) ? row.how : undefined;
}

export interface WordHows {
  get(language: string, word: string): WordHow | undefined;
  /** The language's words with a kept `how`. */
  all(language: string): ReadonlyMap<string, WordHow>;
  /** The row as stored: with the word's `how` when one is kept. */
  row<R extends VocabRow>(row: R): R;
  /** Rows read from the database. Words with a change of this session not stored yet (`waiting`) keep theirs. */
  read(language: string, rows: readonly VocabRow[], waiting?: ReadonlyMap<string, unknown>): void;
  /** A word's row read again (another tab stored it), or none (it was deleted). */
  take(language: string, word: string, row: VocabRow | undefined): void;
  /** Levels set: a word whose level changed loses its `how` (HiLight's own marks put it back, see mark). */
  set(language: string, changes: readonly (readonly [string, { before: Level; after: Level }])[]): void;
  /** A word's level moved away or changed without a known `how` (forms joined). */
  forget(language: string, word: string): void;
  /**
   * Rows taken from a file (`rows`, under their keys) with what the file held (`given`): each row keeps the file's
   * `how` when it has one; otherwise a row that changes the level here (`here`, absent: not read) loses it. With
   * `changedBy`, a row that changes the level gets that instead. Puts the `how` kept on each row too.
   */
  imported(language: string, rows: VocabRow[], given: readonly VocabRow[], here: ReadonlyMap<string, Level> | undefined, changedBy?: WordHow): void;
  /** HiLight marked these words, which have these levels now: returns the words whose `how` changed. */
  mark(language: string, words: readonly string[], levels: ReadonlyMap<string, Level>, how: WordHow): { word: string; level: Level }[];
}

export function createWordHows(): WordHows {
  const byLanguage = new Map<string, Map<string, WordHow>>();
  const of = (language: string): Map<string, WordHow> => {
    let found = byLanguage.get(language);
    if (!found) byLanguage.set(language, (found = new Map()));
    return found;
  };
  const put = (language: string, word: string, how: WordHow | undefined): void => {
    if (how === undefined) byLanguage.get(language)?.delete(word);
    else of(language).set(word, how);
  };

  return {
    get: (language, word) => byLanguage.get(language)?.get(word),
    all: (language) => byLanguage.get(language) ?? new Map(),
    row(row) {
      const how = byLanguage.get(row.language)?.get(row.word);
      if (how === undefined) {
        if (!('how' in row)) return row;
        const { how: _dropped, ...rest } = row;
        return rest as typeof row;
      }
      return { ...row, how };
    },
    read(language, rows, waiting) {
      for (const row of rows) if (!waiting?.has(row.word)) put(language, row.word, howOfRow(row));
    },
    take: (language, word, row) => put(language, word, row && howOfRow(row)),
    set(language, changes) {
      for (const [word, { before, after }] of changes) if (before !== after) put(language, word, undefined);
    },
    forget: (language, word) => put(language, word, undefined),
    imported(language, rows, given, here, changedBy) {
      const fromFile = new Map(given.map((row) => [row.word, howOfRow(row)]));
      for (const row of rows) {
        const changesLevel = here?.get(row.word) !== row.level;
        const how = (changesLevel ? changedBy : undefined) ?? fromFile.get(row.word);
        if (how !== undefined || changesLevel) put(language, row.word, how);
        const kept = byLanguage.get(language)?.get(row.word);
        if (kept === undefined) delete row.how;
        else row.how = kept;
      }
    },
    mark(language, words, levels, how) {
      const marked: { word: string; level: Level }[] = [];
      for (const word of words) {
        const level = levels.get(word);
        if (level === undefined || level === 0 || byLanguage.get(language)?.get(word) === how) continue;
        put(language, word, how);
        marked.push({ word, level });
      }
      return marked;
    },
  };
}
