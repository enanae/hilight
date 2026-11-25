/**
 * The single owner of word levels. Saved words of each loaded language are
 * kept in memory so reads are synchronous; every change is written through
 * to the database and announced to subscribers.
 */
import type { Level, VocabChange, VocabRow, WordLevel } from '../types';
import { deleteWords, getWords, putWords } from './db';

export interface Vocabulary {
  /** Read a language's saved words into memory. Idempotent; concurrent calls share one read. Must resolve before level() or saved() is used for that language. */
  load(language: string): Promise<void>;
  /** The word's level; 0 when it is not saved (or the language is not loaded). */
  level(language: string, word: string): Level;
  /** The saved words (levels 1 and 2) of a loaded language. */
  saved(language: string): WordLevel[];
  /** Set levels (0 forgets the word). Entries that do not change anything are skipped. Returns the previous levels of the entries that changed; undoSet() turns them into an undo. Notifies subscribers once if anything changed. Loads the language first if needed. */
  set(language: string, entries: WordLevel[]): Promise<WordLevel[]>;
  /** Store rows from an export file. Throws if the value is not an array; skips rows that are not a valid VocabRow. Returns the number stored. Notifies once per language. */
  importRows(rows: unknown): Promise<number>;
  /** The rows of a loaded language, as an export file holds them. */
  exportRows(language: string): VocabRow[];
  subscribe(listener: (change: VocabChange) => void): () => void;
}

function isVocabRow(value: unknown): value is VocabRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.language === 'string' && typeof row.word === 'string' && (row.level === 1 || row.level === 2);
}

export function createVocabulary(): Vocabulary {
  const loaded = new Map<string, Map<string, Level>>();
  const loading = new Map<string, Promise<void>>();
  const listeners = new Set<(change: VocabChange) => void>();

  function notify(change: VocabChange): void {
    for (const listener of [...listeners]) listener(change);
  }

  function load(language: string): Promise<void> {
    let pending = loading.get(language);
    if (!pending) {
      pending = getWords(language).then(
        (rows) => {
          loaded.set(language, new Map(rows.map((row) => [row.word, row.level])));
        },
        (error: unknown) => {
          loading.delete(language);
          throw error;
        },
      );
      loading.set(language, pending);
    }
    return pending;
  }

  /** Write the entries to the database: levels 1 and 2 are stored, 0 is deleted. */
  async function persist(language: string, entries: WordLevel[]): Promise<void> {
    const rows: VocabRow[] = [];
    const forgotten: string[] = [];
    for (const { word, level } of entries) {
      if (level === 0) forgotten.push(word);
      else rows.push({ language, word, level });
    }
    await Promise.all([putWords(rows), deleteWords(language, forgotten)]);
  }

  function apply(words: Map<string, Level>, entries: WordLevel[]): void {
    for (const { word, level } of entries) {
      if (level === 0) words.delete(word);
      else words.set(word, level);
    }
  }

  return {
    load,

    level(language, word) {
      return loaded.get(language)?.get(word) ?? 0;
    },

    saved(language) {
      return Array.from(loaded.get(language) ?? [], ([word, level]) => ({ word, level }));
    },

    async set(language, entries) {
      await load(language);
      const words = loaded.get(language);
      if (!words) return [];

      // A word given twice ends at its last level; its "before" is the level it had on entry.
      const changes = new Map<string, { before: Level; after: Level }>();
      for (const { word, level } of entries) {
        const change = changes.get(word) ?? { before: words.get(word) ?? 0, after: level };
        change.after = level;
        changes.set(word, change);
      }
      const changed = [...changes].filter(([, { before, after }]) => before !== after);
      if (changed.length === 0) return [];

      const next = changed.map(([word, { after }]) => ({ word, level: after }));
      const previous = changed.map(([word, { before }]) => ({ word, level: before }));
      apply(words, next);
      try {
        await persist(language, next);
      } catch (error) {
        apply(words, previous);
        throw error;
      }
      notify({ language, entries: next });
      return previous;
    },

    async importRows(rows) {
      if (!Array.isArray(rows)) throw new Error('Expected an array of rows');
      const byLanguage = new Map<string, VocabRow[]>();
      for (const row of rows as unknown[]) {
        if (!isVocabRow(row)) continue;
        const clean: VocabRow = { language: row.language, word: row.word, level: row.level };
        const group = byLanguage.get(row.language);
        if (group) group.push(clean);
        else byLanguage.set(row.language, [clean]);
      }

      let stored = 0;
      for (const [language, languageRows] of byLanguage) {
        // A read in flight would otherwise miss the rows written below.
        await loading.get(language);
        await putWords(languageRows);
        const words = loaded.get(language);
        if (words) for (const row of languageRows) words.set(row.word, row.level);
        stored += languageRows.length;
        notify({ language, entries: languageRows.map(({ word, level }) => ({ word, level })) });
      }
      return stored;
    },

    exportRows(language) {
      const rows: VocabRow[] = [];
      for (const [word, level] of loaded.get(language) ?? []) if (level !== 0) rows.push({ language, word, level });
      return rows;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Per vocabulary: how many changes it announced, and the number of the last change to each word ("language\nword"). */
const changeLogs = new WeakMap<Pick<Vocabulary, 'subscribe'>, { count: number; words: Map<string, number> }>();

function changeLog(vocab: Pick<Vocabulary, 'subscribe'>): { count: number; words: Map<string, number> } {
  let log = changeLogs.get(vocab);
  if (!log) {
    const created = { count: 0, words: new Map<string, number>() };
    vocab.subscribe(({ language, entries }) => {
      created.count++;
      for (const { word } of entries) created.words.set(`${language}\n${word}`, created.count);
    });
    changeLogs.set(vocab, created);
    log = created;
  }
  return log;
}

/**
 * The undo of a set() call that has just returned `previous`: each word goes
 * back to its earlier level unless it has been changed since, so a word the
 * reader set again (even to the same level) keeps that.
 */
export function undoSet(vocab: Pick<Vocabulary, 'set' | 'subscribe'>, language: string, previous: WordLevel[]): () => Promise<WordLevel[]> {
  const log = changeLog(vocab);
  const since = log.count;
  return () => vocab.set(language, previous.filter(({ word }) => (log.words.get(`${language}\n${word}`) ?? 0) <= since));
}

export const vocabulary: Vocabulary = createVocabulary();
