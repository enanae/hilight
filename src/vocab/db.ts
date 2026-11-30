/**
 * IndexedDB access. Two databases: `hilight-vocab` (saved words and the
 * lemma and definition caches) and `hilight-library` (the last opened book).
 * Names, version and stores match what the earlier app wrote, so saved
 * vocabulary survives the rewrite.
 */
import { openDB, type DBSchema, type IDBPDatabase, type OpenDBCallbacks } from 'idb';
import { readStored, writeStored } from '../storage';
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

/** The record under LAST_BOOK: the place, and in records of earlier versions the file too. */
interface StoredBook {
  file?: Blob;
  name: string;
  sectionIndex: number;
  scrollFraction: number;
}

interface LibrarySchema extends DBSchema {
  books: {
    key: string;
    value: StoredBook | ArrayBuffer;
  };
}

const LAST_BOOK = 'last';
/** The open book's bytes, apart from its place so that saving the place never rewrites them. */
const LAST_BOOK_DATA = 'last-data';

/**
 * Lemma rows written before this tag existed may record a failed fetch as
 * "not in Wiktionary", or hold another language's lemma; they are ignored.
 */
const LEMMA_RULES = 2;

/** Definition rows from before the `text` field was named stored `definition`; the prefix keeps them from being returned. */
const SOURCE_PREFIX = 'v2:';

let vocabDb: Promise<IDBPDatabase<VocabSchema>> | null = null;
let libraryDb: Promise<IDBPDatabase<LibrarySchema>> | null = null;

/** How long an open blocked by another tab waits before the page goes on without the database. */
export const BLOCKED_WAIT_MS = 3000;

/** How long an open that reports nothing waits before the page goes on without the database. */
export const OPEN_WAIT_MS = 8000;

/** The open was blocked by another tab holding an older version open; the page goes on without the database. */
export class DatabaseBlockedError extends Error {}

/** The open neither finished nor failed in time (some browsers have left it hanging); the reader is told storage is unavailable. */
export class DatabaseTimeoutError extends Error {}

/**
 * openDB, except that an open is given up after OPEN_WAIT_MS, or
 * BLOCKED_WAIT_MS once it reports being blocked (and closed if it opens
 * later), and the connection is closed when another tab needs a newer
 * version, so that this tab does not block it in turn. `forget` drops the
 * module's promise, so the next call opens again.
 */
export function open<T>(name: string, version: number, upgrade: OpenDBCallbacks<T>['upgrade'], forget: () => void): Promise<IDBPDatabase<T>> {
  return new Promise((resolve, reject) => {
    let gaveUp = false;
    const giveUp = (error: Error) => () => {
      gaveUp = true;
      reject(error);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    openDB<T>(name, version, {
      upgrade,
      blocked() {
        clearTimeout(timer);
        timer = setTimeout(giveUp(new DatabaseBlockedError(`${name} is blocked by another tab`)), BLOCKED_WAIT_MS);
      },
      blocking(_current, _next, event) {
        forget();
        (event.target as IDBDatabase).close();
      },
      terminated: forget,
    }).then(
      (db) => {
        clearTimeout(timer);
        if (gaveUp) db.close();
        else resolve(db);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
    // Started once openDB has not thrown; its events come later.
    timer = setTimeout(giveUp(new DatabaseTimeoutError(`${name} did not open`)), OPEN_WAIT_MS);
  });
}

function vocab(): Promise<IDBPDatabase<VocabSchema>> {
  vocabDb ??= open<VocabSchema>(
    'hilight-vocab',
    3,
    (db) => {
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
    () => (vocabDb = null),
  ).catch((error: unknown) => {
    // An open that was blocked or hung is not tried again this session: every use would wait again.
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) vocabDb = null;
    throw error;
  });
  return vocabDb;
}

function library(): Promise<IDBPDatabase<LibrarySchema>> {
  libraryDb ??= open<LibrarySchema>(
    'hilight-library',
    1,
    (db) => {
      db.createObjectStore('books');
    },
    () => (libraryDb = null),
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) libraryDb = null;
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

/**
 * Store some of a language's words and delete others in one transaction: all
 * of it is written or none of it. A level moved from a printed form to its
 * dictionary form is a put and a delete, and must not end with the delete alone.
 */
export async function writeWords(language: string, rows: VocabRow[], deleted: string[]): Promise<void> {
  if (rows.length === 0 && deleted.length === 0) return;
  const tx = (await vocab()).transaction('words', 'readwrite');
  await Promise.all([...rows.map((row) => tx.store.put(row)), ...deleted.map((word) => tx.store.delete([language, word])), tx.done]);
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
    const parsed: unknown = JSON.parse(readStored(DELETED_SOURCES_KEY) ?? '[]');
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
  // Not remembered when storage is refused: the next session makes the pass again and finds nothing.
  writeStored(DELETED_SOURCES_KEY, JSON.stringify([...done, ...todo]));
}

// ─── Last opened book ────────────────────────────────────────────────

/**
 * The book is kept as two records: its bytes under LAST_BOOK_DATA, written
 * once when the book is opened, and its name and place under LAST_BOOK,
 * rewritten whenever the place changes. Earlier versions kept the File itself
 * inside the LAST_BOOK record and rewrote it with every change of place;
 * Safari can lose a stored File rewritten while the page is going away, which
 * showed as "Could not reopen your last book" after a reload. Such a record is
 * still read, and moved to the new form the first time it is.
 */
export async function saveBook(book: SavedBook): Promise<void> {
  const bytes = await book.file.arrayBuffer();
  const tx = (await library()).transaction('books', 'readwrite');
  void tx.store.put(bytes, LAST_BOOK_DATA);
  void tx.store.put({ name: book.name, sectionIndex: book.sectionIndex, scrollFraction: book.scrollFraction }, LAST_BOOK);
  await tx.done;
}

export async function loadBook(): Promise<SavedBook | null> {
  const tx = (await library()).transaction('books', 'readonly');
  const [record, bytes] = await Promise.all([tx.store.get(LAST_BOOK), tx.store.get(LAST_BOOK_DATA)]);
  await tx.done;
  if (!record || !('name' in record)) return null;
  const place = { name: record.name, sectionIndex: record.sectionIndex, scrollFraction: record.scrollFraction };
  if (bytes && !('name' in bytes)) return { ...place, file: new Blob([bytes], { type: 'application/epub+zip' }) };
  if (!record.file) return null;
  // The earlier form. Moved when its file can still be read; returned as it is when not, and the caller reports it.
  const file = record.file;
  try {
    const copy = await file.arrayBuffer();
    void saveBook({ ...place, file: new Blob([copy], { type: 'application/epub+zip' }) }).catch(() => {});
    return { ...place, file: new Blob([copy], { type: 'application/epub+zip' }) };
  } catch {
    return { ...place, file };
  }
}

/** Remember where the reader is in the saved book; does nothing when no book is saved. */
export async function saveBookPosition(sectionIndex: number, scrollFraction: number): Promise<void> {
  const tx = (await library()).transaction('books', 'readwrite');
  const book = await tx.store.get(LAST_BOOK);
  if (book && 'name' in book) await tx.store.put({ ...book, sectionIndex, scrollFraction }, LAST_BOOK);
  await tx.done;
}

export async function clearBook(): Promise<void> {
  const tx = (await library()).transaction('books', 'readwrite');
  void tx.store.delete(LAST_BOOK);
  void tx.store.delete(LAST_BOOK_DATA);
  await tx.done;
}
