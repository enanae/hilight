/**
 * IndexedDB access. Two databases: `hilight-vocab` (saved words and the
 * lemma and definition caches) and `hilight-library` (the last opened book).
 * Names, version and stores match what the earlier app wrote, so saved
 * vocabulary survives the rewrite.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DictionaryEntry, VocabRow } from '../types';

interface LemmaRow {
  language: string;
  word: string;
  lemma: string | null;
  rules: number;
}

interface DefinitionRow {
  language: string;
  word: string;
  source: string;
  definition: DictionaryEntry;
}

interface VocabSchema extends DBSchema {
  words: {
    key: [string, string];
    value: VocabRow;
    indexes: { by_language: string; by_level: [string, number] };
  };
  'lemma-cache': {
    key: [string, string];
    value: LemmaRow;
    indexes: { by_language: string };
  };
  'definition-cache': {
    key: [string, string];
    value: DefinitionRow;
  };
}

export interface SavedBook {
  file: Blob;
  name: string;
  sectionIndex: number;
  scrollFraction: number;
}

interface LibrarySchema extends DBSchema {
  books: {
    key: string;
    value: SavedBook;
  };
}

const LAST_BOOK = 'last';

/**
 * Lemma rows written before this tag existed may record a failed fetch as
 * "not in Wiktionary", or hold another language's lemma; they are ignored.
 */
const LEMMA_RULES = 2;

/** Definition rows from before the `text` field was named stored `definition`; the prefix keeps them from being returned. */
const SOURCE_PREFIX = 'v2:';

let vocabDb: Promise<IDBPDatabase<VocabSchema>> | null = null;
let libraryDb: Promise<IDBPDatabase<LibrarySchema>> | null = null;

function vocab(): Promise<IDBPDatabase<VocabSchema>> {
  vocabDb ??= openDB<VocabSchema>('hilight-vocab', 3, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('words')) {
        const words = db.createObjectStore('words', { keyPath: ['language', 'word'] });
        words.createIndex('by_language', 'language');
        words.createIndex('by_level', ['language', 'level']);
      }
      if (!db.objectStoreNames.contains('lemma-cache')) {
        const lemmas = db.createObjectStore('lemma-cache', { keyPath: ['language', 'word'] });
        lemmas.createIndex('by_language', 'language');
      }
      if (!db.objectStoreNames.contains('definition-cache')) {
        db.createObjectStore('definition-cache', { keyPath: ['language', 'word'] });
      }
    },
  }).catch((error: unknown) => {
    vocabDb = null;
    throw error;
  });
  return vocabDb;
}

function library(): Promise<IDBPDatabase<LibrarySchema>> {
  libraryDb ??= openDB<LibrarySchema>('hilight-library', 1, {
    upgrade(db) {
      db.createObjectStore('books');
    },
  }).catch((error: unknown) => {
    libraryDb = null;
    throw error;
  });
  return libraryDb;
}

/** Close both connections so the next call reopens them. For tests that replace the database. */
export async function closeDatabases(): Promise<void> {
  const open = [vocabDb, libraryDb];
  vocabDb = null;
  libraryDb = null;
  for (const pending of open) (await pending?.catch(() => null))?.close();
}

// ─── Words ───────────────────────────────────────────────────────────

export async function getWords(language: string): Promise<VocabRow[]> {
  return (await vocab()).getAllFromIndex('words', 'by_language', language);
}

/** The saved words of every language, for a backup. */
export async function getAllWords(): Promise<VocabRow[]> {
  return (await vocab()).getAll('words');
}

export async function putWords(rows: VocabRow[]): Promise<void> {
  if (rows.length === 0) return;
  const tx = (await vocab()).transaction('words', 'readwrite');
  await Promise.all([...rows.map((row) => tx.store.put(row)), tx.done]);
}

export async function deleteWords(language: string, words: string[]): Promise<void> {
  if (words.length === 0) return;
  const tx = (await vocab()).transaction('words', 'readwrite');
  await Promise.all([...words.map((word) => tx.store.delete([language, word])), tx.done]);
}

// ─── Lemma cache ─────────────────────────────────────────────────────

/** Cached dictionary forms: word -> lemma, or null when Wiktionary has no entry for the word. */
export async function getLemmas(language: string): Promise<Map<string, string | null>> {
  const rows = await (await vocab()).getAllFromIndex('lemma-cache', 'by_language', language);
  const lemmas = new Map<string, string | null>();
  for (const row of rows) if (row.rules === LEMMA_RULES) lemmas.set(row.word, row.lemma);
  return lemmas;
}

export async function putLemmas(language: string, lemmas: Map<string, string | null>): Promise<void> {
  if (lemmas.size === 0) return;
  const tx = (await vocab()).transaction('lemma-cache', 'readwrite');
  const puts = Array.from(lemmas, ([word, lemma]) => tx.store.put({ language, word, lemma, rules: LEMMA_RULES }));
  await Promise.all([...puts, tx.done]);
}

/** Remove one cached lemma, so the next lookup asks Wiktionary again. */
export async function deleteLemma(language: string, word: string): Promise<void> {
  await (await vocab()).delete('lemma-cache', [language, word]);
}

// ─── Definition cache ────────────────────────────────────────────────

/** A definition cached from the given source, or null. */
export async function getDefinition(language: string, word: string, source: string): Promise<DictionaryEntry | null> {
  const row = await (await vocab()).get('definition-cache', [language, word]);
  return row && row.source === SOURCE_PREFIX + source ? row.definition : null;
}

export async function putDefinition(
  language: string,
  word: string,
  source: string,
  entry: DictionaryEntry,
): Promise<void> {
  await (await vocab()).put('definition-cache', { language, word, source: SOURCE_PREFIX + source, definition: entry });
}

/** The sources whose definitions deleteDefinitionsFrom has deleted on this device. */
const DELETED_SOURCES_KEY = 'hilight-deleted-definition-sources';

function deletedSources(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DELETED_SOURCES_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Delete the definitions cached from sources no longer used (an older cache
 * key), with or without the v2: prefix; other sources' rows are kept. One pass
 * over the store, done once per device: the sources done are remembered.
 */
export async function deleteDefinitionsFrom(sources: readonly string[]): Promise<void> {
  const done = deletedSources();
  const todo = sources.filter((source) => !done.includes(source));
  if (todo.length === 0) return;
  const stale = new Set(todo.flatMap((source) => [source, SOURCE_PREFIX + source]));
  const tx = (await vocab()).transaction('definition-cache', 'readwrite');
  for (let cursor = await tx.store.openCursor(); cursor; cursor = await cursor.continue()) {
    if (stale.has(cursor.value.source)) void cursor.delete();
  }
  await tx.done;
  try {
    localStorage.setItem(DELETED_SOURCES_KEY, JSON.stringify([...done, ...todo]));
  } catch {
    // Not remembered: the next session makes the pass again and finds nothing.
  }
}

// ─── Last opened book ────────────────────────────────────────────────

export async function saveBook(book: SavedBook): Promise<void> {
  await (await library()).put('books', book, LAST_BOOK);
}

export async function loadBook(): Promise<SavedBook | null> {
  return (await (await library()).get('books', LAST_BOOK)) ?? null;
}

/** Remember where the reader is in the saved book; does nothing when no book is saved. */
export async function saveBookPosition(sectionIndex: number, scrollFraction: number): Promise<void> {
  const tx = (await library()).transaction('books', 'readwrite');
  const book = await tx.store.get(LAST_BOOK);
  if (book) await tx.store.put({ ...book, sectionIndex, scrollFraction }, LAST_BOOK);
  await tx.done;
}

export async function clearBook(): Promise<void> {
  await (await library()).delete('books', LAST_BOOK);
}
