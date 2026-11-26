/**
 * The single owner of word levels. Saved words of each loaded language are
 * kept in memory so reads are synchronous; every change is written through
 * to the database and announced to subscribers. When the database cannot be
 * read or written, the words are kept in memory for the session and the
 * problem is reported (see storage.ts); levels change on the page all the same.
 * Changes that could not be written are written again with the next change
 * to their language. A language that could not be read is not written at all
 * (that could undo stored words): its read is tried again on the next load or
 * change, and once it works the stored words and the session's changes are
 * merged and writing resumes.
 */
import { isStoredLevel, type Level, type VocabChange, type VocabRow, type WordLevel } from '../types';
import { reportStorageProblem } from '../storage';
import { DatabaseBlockedError, deleteWords, getWords, putWords } from './db';

export interface Vocabulary {
  /** Read a language's saved words into memory. Idempotent; concurrent calls share one read. Must resolve before level() or saved() is used for that language. */
  load(language: string): Promise<void>;
  /** The word's level; 0 when it is not saved (or the language is not loaded). */
  level(language: string, word: string): Level;
  /** The saved words (every level but 0) of a loaded language. */
  saved(language: string): WordLevel[];
  /** Set levels (0 forgets the word). Entries that do not change anything are skipped. Returns the previous levels of the entries that changed; undoSet() turns them into an undo. Notifies subscribers once if anything changed. Loads the language first if needed. A change that cannot be stored is kept in memory and reported, not thrown. */
  set(language: string, entries: WordLevel[]): Promise<WordLevel[]>;
  /** Store rows from an export file. Throws if the value is not an array; skips rows that are not a valid VocabRow. Returns the number stored (in memory only, when the database refuses them). Notifies once per language. */
  importRows(rows: unknown): Promise<number>;
  /** The rows of a loaded language, as an export file holds them. */
  exportRows(language: string): VocabRow[];
  subscribe(listener: (change: VocabChange) => void): () => void;
}

function isVocabRow(value: unknown): value is VocabRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.language === 'string' && typeof row.word === 'string' && isStoredLevel(row.level);
}

export function createVocabulary(): Vocabulary {
  const loaded = new Map<string, Map<string, Level>>();
  /** Reads in flight, by language. */
  const reading = new Map<string, Promise<Map<string, Level>>>();
  /** Languages whose saved words could not be read: their map holds only this session's changes. */
  const unread = new Set<string>();
  /** Per language, changes not stored yet (0 deletes the word). */
  const unsaved = new Map<string, Map<string, Level>>();
  const listeners = new Set<(change: VocabChange) => void>();

  function notify(change: VocabChange): void {
    for (const listener of [...listeners]) listener(change);
  }

  /** The language's words in memory, read first when they are not (or could not be). */
  function wordsOf(language: string): Promise<Map<string, Level>> {
    const words = loaded.get(language);
    if (words && !unread.has(language)) return Promise.resolve(words);
    let pending = reading.get(language);
    if (!pending) {
      pending = read(language).finally(() => reading.delete(language));
      reading.set(language, pending);
    }
    return pending;
  }

  async function read(language: string): Promise<Map<string, Level>> {
    const before = loaded.get(language);
    let rows: VocabRow[];
    try {
      rows = await getWords(language);
    } catch (error) {
      if (!unread.has(language)) console.error('[hilight] could not read saved words:', error);
      unread.add(language);
      reportStorageProblem(error instanceof DatabaseBlockedError ? 'blocked' : 'unavailable');
      const words = before ?? new Map<string, Level>();
      loaded.set(language, words);
      return words;
    }
    // The stored words, with this session's changes that are not stored yet on top.
    const words = new Map(rows.map((row) => [row.word, row.level]));
    apply(words, Array.from(unsaved.get(language) ?? [], ([word, level]) => ({ word, level })));
    loaded.set(language, words);
    if (unread.delete(language)) {
      const shown = before ?? new Map<string, Level>();
      const appeared = [...words].filter(([word, level]) => shown.get(word) !== level).map(([word, level]) => ({ word, level }));
      await flush(language);
      if (appeared.length > 0) notify({ language, entries: appeared });
    }
    return words;
  }

  function load(language: string): Promise<void> {
    return wordsOf(language).then(() => undefined);
  }

  /** Note entries to be stored with the language's next write. */
  function remember(language: string, entries: WordLevel[]): void {
    let changes = unsaved.get(language);
    if (!changes) unsaved.set(language, (changes = new Map()));
    for (const { word, level } of entries) changes.set(word, level);
  }

  /** Write the language's unstored changes: levels other than 0 are stored, 0 is deleted. Nothing is written to a language that could not be read. A failure is reported, not thrown; the changes are kept for the next write. */
  async function flush(language: string): Promise<void> {
    const changes = unsaved.get(language);
    if (!changes || changes.size === 0 || unread.has(language)) return;
    const batch = [...changes];
    const rows: VocabRow[] = [];
    const forgotten: string[] = [];
    for (const [word, level] of batch) {
      if (level === 0) forgotten.push(word);
      else rows.push({ language, word, level });
    }
    try {
      await Promise.all([putWords(rows), deleteWords(language, forgotten)]);
    } catch (error) {
      console.error('[hilight] could not save words:', error);
      reportStorageProblem('words-not-saved');
      return;
    }
    // A word changed again during the write is left for the next one.
    for (const [word, level] of batch) if (changes.get(word) === level) changes.delete(word);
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
      const words = await wordsOf(language);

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
      remember(language, next);
      await flush(language);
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
        const entries = languageRows.map(({ word, level }) => ({ word, level }));
        // A read in flight would otherwise miss the rows written below.
        await reading.get(language);
        if (loaded.has(language)) {
          apply(await wordsOf(language), entries);
          remember(language, entries);
          await flush(language);
        } else {
          try {
            await putWords(languageRows);
          } catch (error) {
            console.error('[hilight] could not save imported words:', error);
            reportStorageProblem('words-not-saved');
            // Held in memory on top of the language's stored words, and written with its next change.
            apply(await wordsOf(language), entries);
            remember(language, entries);
          }
        }
        stored += languageRows.length;
        notify({ language, entries });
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
