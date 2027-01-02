/**
 * IndexedDB access. Two databases: `hilight-vocab` (saved words and the
 * lemma and definition caches) and `hilight-library` (the books on the shelf:
 * the last few opened, each with its place).
 * Names, version and stores match what the earlier app wrote, so saved
 * vocabulary survives the rewrite.
 */
import { openDB, unwrap, type DBSchema, type IDBPDatabase, type IDBPObjectStore, type OpenDBCallbacks } from 'idb';
import { connectionLost, isQuotaError, onBeforeRetry, onConnectionLost, readStored, writeStored } from '../storage';
import type { DictionaryEntry, VocabRow } from '../types';
import type { KeptBookRead } from './book-read';
import { slicePauses } from '../reader/slices';
import { oneWordForms } from '../text/word-key';
import { againWhenShown, endWhenPutAway, isPutAway } from '../put-away';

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

/** A book on the shelf, without its bytes: what the start screen lists. */
export interface ShelfBook {
  /** The book's key (see bookKey in state.ts), or its file name when it has no title. */
  id: string;
  /** The file's name. */
  name: string;
  title: string;
  author: string;
  /** The language the book was read in. */
  language: string;
  sectionIndex: number;
  scrollFraction: number;
  /** The first word on screen, as characters of the section's text before it (text-place.ts); absent before it was kept. */
  textOffset?: number;
  /** How many parts the book has; absent for books kept before it was saved. */
  sectionCount?: number;
  /** How far through the book's text the reader was, 0..1; absent until measured. */
  progress?: number;
  /** How far through the book's story the reader was, 0..1, as the bottom bar says it; absent until measured. */
  story?: number;
  /** The text of the page where the reader stopped, from its first word on, for Home; absent before it was kept. */
  pageText?: string;
  /** When the reader last had the book open: when they opened it, or closed it if they have since. In milliseconds since 1970. */
  openedAt: number;
  /**
   * When the book was first put on the shelf, in milliseconds since 1970; absent for books kept before this was saved,
   * whose start is not known (the end of the book then shows only how much is known now).
   */
  firstOpenedAt?: number;
  /** The book at its first opening, once its words were read: the share of its running words known (0..1) and how many of its different words had a level. */
  start?: BookStart;
  /** A text the reader pasted, not a book: it has its own places on the shelf (withinShelf). */
  pasted?: true;
}

/** How much of a book the reader knew when they first opened it (see ShelfBook.start). */
export interface BookStart {
  known: number;
  marked: number;
}

/** What a shelf entry keeps when the book is opened again (saveBook rewrites the rest). */
const KEPT_ON_REOPENING = ['firstOpenedAt', 'start', 'pasted', 'pageText'] as const;

/**
 * How far through a shelf book the reader is, 0..1: the share of its story, as the bottom bar says it; for a book last
 * read before that was kept, the share of its text, or of its parts when its text was never measured; 0 when none is
 * known.
 */
export function shelfProgress(book: ShelfBook): number {
  if (book.story !== undefined) return Math.min(1, Math.max(0, book.story));
  if (book.progress !== undefined) return Math.min(1, Math.max(0, book.progress));
  return book.sectionCount ? Math.min(1, (book.sectionIndex + book.scrollFraction) / book.sectionCount) : 0;
}

/** A book with its bytes, as opened again. */
export interface SavedBook {
  file: Blob;
  /** The language it is read in; absent for a book kept before the shelf. */
  language?: string;
  name: string;
  sectionIndex: number;
  scrollFraction: number;
  /** The first word on screen, when it was kept (ShelfBook.textOffset). */
  textOffset?: number;
  /** Absent for a book kept by an earlier version (LEGACY_BOOK). */
  id?: string;
}

/** The record under LEGACY_BOOK: the place, and in records of earlier versions the file too. */
/** The saved Japanese words by the language pack they were marked with, and the pack they were last read with. */
export interface JapaneseByPack {
  pack: string;
  marked: { pack: string; words: string[] }[];
}

interface LegacyBook {
  file?: Blob;
  name: string;
  sectionIndex: number;
  scrollFraction: number;
}

interface LibrarySchema extends DBSchema {
  books: {
    key: string;
    value: LegacyBook | ArrayBuffer | ShelfBook[] | string | KeptWordCounts | ShelfBookRead | JapaneseByPack;
  };
}

/** The list of books on the shelf, most recently opened first. */
const SHELF = 'shelf';
/** The id of the book open when the page was left, reopened at the next start; absent when the reader closed it. */
const OPEN_BOOK = 'open';
/** Where a shelf book's bytes are kept, apart from its place so that saving the place never rewrites them. */
const bookData = (id: string): string => `data:${id}`;
/** Where a book's word counts are kept once its words were read, for Practice's order (bookWordsOf) and the start page (startPageWords). */
const bookWordCounts = (id: string): string => `words:${id}`;
/** Where the read of the whole book is kept, so that opening it again does not read it through (kept-reads.ts). */
const bookRead = (id: string): string => `read:${id}`;
/** Which saved Japanese words were marked with which language pack (app/both-japanese-packs.ts). Among the books, since it says how they are read; left out of backups. */
const JAPANESE_BY_PACK = 'japanese-by-pack';
/** The one book kept by versions before the shelf: its place, and its bytes under LEGACY_DATA. */
const LEGACY_BOOK = 'last';
const LEGACY_DATA = 'last-data';

/** How many books the shelf keeps; the one opened longest ago goes first. */
export const SHELF_MAX = 6;

/** How many pasted texts the shelf keeps beside the books. */
export const PASTED_MAX = 3;

/**
 * What the shelf keeps of a list with the one opened last first: the first books and the first pasted texts, each
 * counted alone. A pasted text never takes the place of a book, which would look like the book was lost.
 */
function withinShelf<T extends Pick<ShelfBook, 'pasted'>>(list: readonly T[]): T[] {
  let books = 0;
  let texts = 0;
  return list.filter((entry) => (entry.pasted ? ++texts <= PASTED_MAX : ++books <= SHELF_MAX));
}

/** The one that goes when the browser has no room for `entry`: the oldest pasted text, else the oldest book, but no book for a pasted text. */
function firstToGo(entry: ShelfBook, others: readonly ShelfBook[]): ShelfBook | undefined {
  return others.filter((other) => other.pasted).at(-1) ?? (entry.pasted ? undefined : others.at(-1));
}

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
 *
 * A database that opens without one of its `stores` (something else made it first, empty, at this version) is repaired:
 * it is opened again one version up, so that `upgrade`, which makes only the stores that are missing, runs. The version
 * it was repaired to is kept, so that later opens ask for it; a database at a version above that is still refused, as
 * one made by a newer HiLight.
 */
export async function open<T>(
  name: string,
  version: number,
  upgrade: OpenDBCallbacks<T>['upgrade'],
  forget: () => void,
  stores: readonly string[],
): Promise<IDBPDatabase<T>> {
  // A lost connection (storage.ts) is forgotten, so that the next write opens this database again.
  forgetWhenLost.get(name)?.();
  forgetWhenLost.set(name, onConnectionLost(forget));
  const repairedTo = Number(readStored(repairedKey(name))) || 0;
  const db = await openWithin<T>(name, Math.max(version, repairedTo), upgrade, forget).catch((error: unknown) => {
    // The caller keeps a blocked or hung open as failed, so that each use does not wait again; the next retry of
    // waiting changes (storage.ts, every 20 seconds) forgets it, so that the database is opened again then.
    if (error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError) {
      const stop = onBeforeRetry(() => {
        stop();
        forget();
      });
    }
    throw error;
  });
  if (stores.every((store) => (db.objectStoreNames as DOMStringList).contains(store))) return db;
  const repaired = db.version + 1;
  db.close();
  writeStored(repairedKey(name), String(repaired));
  return openWithin<T>(name, repaired, upgrade, forget);
}

/**
 * A request in a transaction whose `done` the caller awaits. When the transaction fails, each of its requests fails
 * too; the caller hears it once, from `done`, so a request's own failure is handled here rather than left unhandled,
 * where it would reach the reader as "Something went wrong" (Ane's iPhone, 18 Dec: Safari had dropped the database
 * while the page was put away, and a delete in the transaction failed with "Attempt to delete range from database
 * without an in-progress transaction"). Use it for every request that is not itself awaited.
 */
export function queued(request: Promise<unknown>): void {
  request.catch(() => undefined);
}

/**
 * A read, made once more on a fresh connection when it fails. Safari drops a page's connection while the page is put
 * away, and the first read after that fails though everything is still stored: taken as "nothing there", it showed a
 * reader's start page without their books and left their words out of a backup. A database that is blocked or does not
 * open is not waited for twice.
 */
export async function readAgainIfItFails<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError) throw error;
    connectionLost();
    return read();
  }
}

/**
 * Wait for a transaction whose requests have all been made, and let the browser finish it without the page. Otherwise the
 * page has to hear of each request before the transaction can end, and one begun as the reader leaves was given up: on a
 * slow phone, a note typed just before a reload was lost (25 Dec 2026, notes.e2e.mjs).
 */
export async function finished(tx: { commit?(): void; done: Promise<void> }, requests: readonly Promise<unknown>[]): Promise<void> {
  // Older browsers (Safari before 15) have no commit: there the page hears of each request, as before.
  tx.commit?.();
  await Promise.all([...requests, tx.done]);
}

/** For each database, how to stop forgetting its last connection when a connection is lost (one listener each). */
const forgetWhenLost = new Map<string, () => void>();

/** Where the version a database was repaired to is kept (see open). */
const repairedKey = (name: string): string => `hilight-repaired-${name}`;

/** Steps of a wait for a database (afterWaiting). */
const WAIT_STEP_MS = 250;

/**
 * Writes of saved words in progress (putWords, writeWords, deleteWords). Each writes through the plain IndexedDB store,
 * not idb's wrapped one, whose promise per row made 45 MB of short-lived objects for a backup of 30,000 words; a row
 * that fails ends the transaction, and tx.done says so.
 */
let writing = 0;
/** While such a write runs, a wait counts this many times slower: an 8 s wait lasts at most about a minute. */
const WRITING_SLOWS_WAIT = 8;

async function whileWriting(write: () => Promise<void>): Promise<void> {
  writing++;
  try {
    await write();
  } finally {
    writing--;
  }
}

/**
 * Calls `then` after `ms` of waiting for a database, counting no time the page spent busy, and time in which this
 * page's own writes of saved words were in progress only in part: a chain of short timers. Safari on an iPhone opens no
 * other database while a big write runs, and with one 8 s timer it gave up on hilight-changes and hilight-phrases while
 * a backup of 30,000 words was added, then told the reader that changes might not be saved. Returns a stop.
 */
function afterWaiting(ms: number, then: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let left = ms;
  const step = () => {
    left -= writing === 0 ? WAIT_STEP_MS : WAIT_STEP_MS / WRITING_SLOWS_WAIT;
    if (left <= 0) then();
    else timer = setTimeout(step, WAIT_STEP_MS);
  };
  timer = setTimeout(step, WAIT_STEP_MS);
  return () => clearTimeout(timer);
}

function openWithin<T>(name: string, version: number, upgrade: OpenDBCallbacks<T>['upgrade'], forget: () => void): Promise<IDBPDatabase<T>> {
  return new Promise((resolve, reject) => {
    let gaveUp = false;
    const giveUp = (error: Error) => () => {
      gaveUp = true;
      reject(error);
    };
    let stopWaiting = () => {};
    openDB<T>(name, version, {
      upgrade,
      blocked() {
        stopWaiting();
        stopWaiting = afterWaiting(BLOCKED_WAIT_MS, giveUp(new DatabaseBlockedError(`${name} is blocked by another tab`)));
      },
      blocking(_current, _next, event) {
        forget();
        (event.target as IDBDatabase).close();
      },
      terminated: forget,
    }).then(
      (db) => {
        stopWaiting();
        if (gaveUp) db.close();
        else resolve(db);
      },
      (error: unknown) => {
        stopWaiting();
        reject(error);
      },
    );
    // Started once openDB has not thrown; its events come later.
    stopWaiting = afterWaiting(OPEN_WAIT_MS, giveUp(new DatabaseTimeoutError(`${name} did not open`)));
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
    ['words', 'lemma-cache', 'definition-cache'],
  ).catch((error: unknown) => {
    // An open that was blocked or hung is kept as failed until the next retry of waiting changes (see open): every use would wait again.
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) vocabDb = null;
    throw error;
  });
  return vocabDb;
}

function library(): Promise<IDBPDatabase<LibrarySchema>> {
  libraryDb ??= openLibrary().then((db) => {
    endWhenPutAway(unwrap(db));
    return db;
  });
  return libraryDb;
}

function openLibrary(): Promise<IDBPDatabase<LibrarySchema>> {
  return open<LibrarySchema>(
    'hilight-library',
    1,
    (db) => {
      if (!db.objectStoreNames.contains('books')) db.createObjectStore('books');
    },
    () => (libraryDb = null),
    ['books'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) libraryDb = null;
    throw error;
  });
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
  // By the rows' own key, which starts with the language: through the index by_language each row is looked up twice.
  return readAgainIfItFails(async () => (await vocab()).getAll('words', IDBKeyRange.bound([language], [language, []])));
}

/** Which of these languages have any saved word on this device (the start page's language menu lists them first). */
export async function languagesWithWords(languages: readonly string[]): Promise<Set<string>> {
  const db = await vocab();
  const counts = await Promise.all(languages.map((language) => db.countFromIndex('words', 'by_language', language)));
  return new Set(languages.filter((_, i) => counts[i]! > 0));
}

/** The stored rows of some of a language's words; a word with no row is left out. */
export async function getWordRows(language: string, words: readonly string[]): Promise<VocabRow[]> {
  const tx = (await vocab()).transaction('words');
  const rows = await Promise.all(words.map((word) => tx.store.get([language, word])));
  return rows.filter((row): row is VocabRow => row !== undefined);
}

/** The saved words of every language at once: for small checks in tests. The app reads them a language at a time. */
export async function getAllWords(): Promise<VocabRow[]> {
  return (await vocab()).getAll('words');
}

/** The languages with saved words on this device, any code at all, read from the index without reading the words. */
export async function storedLanguages(): Promise<string[]> {
  const found: string[] = [];
  let cursor = await (await vocab()).transaction('words').store.index('by_language').openKeyCursor(null, 'nextunique');
  while (cursor) {
    found.push(String(cursor.key));
    cursor = await cursor.continue();
  }
  return found;
}

/** Whether any word is saved on this device, without reading the words. */
export async function hasSavedWords(): Promise<boolean> {
  return (await (await vocab()).count('words')) > 0;
}

/** Whether at least this many words are saved on this device, in all languages, without reading them. */
export async function hasAtLeastWords(count: number): Promise<boolean> {
  return (await (await vocab()).count('words')) >= count;
}

/** How many rows of one write are handed to the database in one go. */
const ROWS_PER_STEP = 250;

/**
 * Make the requests of one transaction a few hundred at a time, each lot once the one before is done: 4,000 deletes in
 * one go held a phone slowed four times for 0.15 s. The transaction stays open meanwhile, since a request is always
 * waiting, so all of it is written or none.
 */
function inSteps(requests: readonly (() => IDBRequest)[]): void {
  const step = (from: number) => {
    const to = Math.min(from + ROWS_PER_STEP, requests.length);
    let last: IDBRequest | null = null;
    for (let i = from; i < to; i++) last = requests[i]!();
    if (last && to < requests.length) last.addEventListener('success', () => step(to));
  };
  step(0);
}

export async function putWords(rows: VocabRow[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await vocab();
  await whileWriting(async () => {
    const tx = db.transaction('words', 'readwrite');
    const store = unwrap(tx.store);
    inSteps(rows.map((row) => () => store.put(row)));
    await tx.done;
  });
}

/**
 * Store some of a language's words and delete others in one transaction: all
 * of it is written or none of it. A level moved from a printed form to its
 * dictionary form is a put and a delete, and must not end with the delete alone.
 */
export async function writeWords(language: string, rows: VocabRow[], deleted: string[]): Promise<void> {
  if (rows.length === 0 && deleted.length === 0) return;
  const db = await vocab();
  await whileWriting(async () => {
    const tx = db.transaction('words', 'readwrite');
    const store = unwrap(tx.store);
    inSteps([...rows.map((row) => () => store.put(row)), ...deleted.map((word) => () => store.delete([language, word]))]);
    await tx.done;
  });
}

export async function deleteWords(language: string, words: string[]): Promise<void> {
  if (words.length === 0) return;
  const db = await vocab();
  await whileWriting(async () => {
    const tx = db.transaction('words', 'readwrite');
    const store = unwrap(tx.store);
    inSteps(words.map((word) => () => store.delete([language, word])));
    await tx.done;
  });
}

// ─── Lemma cache ─────────────────────────────────────────────────────

/** Cached dictionary forms: word -> lemma, or null when Wiktionary has no entry for the word. */
export async function getLemmas(language: string): Promise<Map<string, string | null>> {
  return oneWordForms(language, await getLemmasAsStored(language));
}

/** The same as they were stored: until 2.5.0 some name several words ("so eine" for sonne). */
export async function getLemmasAsStored(language: string): Promise<Map<string, string | null>> {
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

// ─── Definition cache ────────────────────────────────────────────────

/**
 * The stored entry of a word if it was kept under one of `sources` (the current cache key, or earlier ones), with the
 * key it was kept under; null otherwise. One read whichever key it is under.
 */
export async function getDefinitionFrom(language: string, word: string, sources: readonly string[]): Promise<{ entry: DictionaryEntry; source: string } | null> {
  const row = await definitionRow(language, word);
  const source = typeof row?.source === 'string' && row.source.startsWith(SOURCE_PREFIX) ? row.source.slice(SOURCE_PREFIX.length) : null;
  return row && source !== null && sources.includes(source) ? { entry: row.definition, source } : null;
}

/** A read of the definition cache waiting to be made with the others asked for at the same moment. */
interface DefinitionRead {
  key: [string, string];
  resolve(row: DefinitionRow | undefined): void;
  reject(error: unknown): void;
}

let readsWaiting: DefinitionRead[] = [];

/**
 * A word's row of the definition cache. Rows asked for at the same moment are read together, in one transaction:
 * Vocabulary asks for each of its first 300 rows as it opens, and 300 transactions of one read each kept the page
 * busy while the list came in.
 */
function definitionRow(language: string, word: string): Promise<DefinitionRow | undefined> {
  return new Promise((resolve, reject) => {
    if (readsWaiting.length === 0) queueMicrotask(() => void readTogether(readsWaiting.splice(0)));
    readsWaiting.push({ key: [language, word], resolve, reject });
  });
}

async function readTogether(reads: readonly DefinitionRead[]): Promise<void> {
  try {
    const store = (await vocab()).transaction('definition-cache').store;
    const rows = await Promise.all(reads.map((read) => store.get(read.key)));
    // Handed back a few at a time: what each asker does with its row (a gloss worked out and drawn) all at once would
    // hold the page as long as the 300 reads did.
    const pause = slicePauses();
    for (const [i, read] of reads.entries()) {
      read.resolve(rows[i]);
      await pause();
    }
  } catch (error) {
    for (const read of reads) read.reject(error);
  }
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

// ─── The shelf: the books opened last ────────────────────────────────

type BooksStore = IDBPObjectStore<LibrarySchema, ['books'], 'books', 'readwrite'>;

/**
 * Change the kept books in one transaction, which `change` may read in before it writes. A page put away meanwhile makes
 * the change again when it is shown, with the time it was first made: a page opened anew may have changed a book since.
 */
async function changeBooks<T>(change: (store: BooksStore, firstMadeAt: number | null) => Promise<T>): Promise<T> {
  return againWhenShown(async (firstMadeAt) => {
    const tx = (await library()).transaction('books', 'readwrite');
    queued(tx.done);
    const changed = await change(tx.store, firstMadeAt);
    await tx.done;
    return changed;
  });
}

/** Whether the reader has opened a book after a change was first made, which is made again now: the change is out of date. */
const openedSince = (book: ShelfBook, firstMadeAt: number | null): boolean => firstMadeAt !== null && book.openedAt > firstMadeAt;

/** The books on the shelf, the one the reader had open last first: every place that asks for the last book takes it from this order. */
export async function shelfBooks(): Promise<ShelfBook[]> {
  await storePlaceLeft();
  const shelf = await readAgainIfItFails(async () => (await library()).get('books', SHELF));
  return Array.isArray(shelf) ? lastOpenFirst(shelf) : [];
}

/** Books by when they were last open, the latest first; of two with the same time, the one listed first. */
function lastOpenFirst(books: readonly ShelfBook[]): ShelfBook[] {
  return [...books].sort((a, b) => b.openedAt - a.openedAt);
}

/**
 * Books with no time later than `now`: one kept while the device's clock was wrong would stay the last one open for good.
 * Such a book is given the time `opened`, that of the book opened now, which is listed before it.
 */
function noneAfter(books: readonly ShelfBook[], now: number, opened = now): ShelfBook[] {
  return books.map((book) => (book.openedAt > now ? { ...book, openedAt: opened } : book));
}

/** A shelf book's bytes, or null when they are gone. */
export async function shelfBookFile(id: string): Promise<Blob | null> {
  const bytes = await readAgainIfItFails(async () => (await library()).get('books', bookData(id)));
  return isBytes(bytes) ? new Blob([bytes], { type: 'application/epub+zip' }) : null;
}

/**
 * Put a book first on the shelf, keep its bytes, and make it the book reopened
 * at the next start. The books and texts the shelf has no place for go (withinShelf). When the browser refuses
 * the bytes for want of space, others make room one at a time (firstToGo); the error is passed on when there is none left to remove.
 * The bytes are written once per book (Safari can lose a stored file rewritten
 * while the page goes away); its place is rewritten with the list.
 * `stillOpen` is asked once the bytes are read, which takes a moment for a large book: a book closed meanwhile, or
 * followed by another, is kept but is not the one reopened.
 */
export async function saveBook(book: Omit<ShelfBook, 'openedAt'> & { file: Blob }, stillOpen: () => boolean = () => true): Promise<{ id: string; removed: string[] }> {
  const openedAt = Date.now();
  const { file, ...named } = book;
  const bytes = await file.arrayBuffer();
  const entry = { ...named, id: await shelfIdFor(named.id, bytes) };
  // The titles of the books taken off the shelf to make room, so that the reader is told (they went silently).
  const removed: string[] = [];
  for (;;) {
    try {
      await putBook({ ...entry, openedAt }, bytes, stillOpen);
      return { id: entry.id, removed };
    } catch (error) {
      // What the books' reads take goes before any book does: they are made again when needed.
      if (isQuotaError(error) && (await dropAllBookReads()) > 0) continue;
      const others = (await shelfBooks()).filter((b) => b.id !== entry.id);
      const oldest = firstToGo({ ...entry, openedAt }, others);
      if (!isQuotaError(error) || !oldest) throw error;
      await removeShelfBook(oldest.id);
      removed.push(oldest.title || oldest.name);
    }
  }
}

/**
 * The shelf id for a book's bytes: the id its title and author give, unless another file is kept under it (two books
 * with the same title, or two without one), when the next free "<id>\n2", "<id>\n3"... is used, so that neither
 * replaces the other. The same file opened again finds the id it was kept under.
 */
/** The shelf's copies of a book: the books kept under its id, and under "<id>\n2", "<id>\n3"... (see shelfIdFor), most recently opened first. */
export async function shelfCopiesOf(base: string): Promise<ShelfBook[]> {
  return (await shelfBooks()).filter((b) => b.id === base || (b.id.startsWith(`${base}\n`) && /^\d+$/.test(b.id.slice(base.length + 1))));
}

/** The shelf id these bytes are kept under, among the copies of a book (shelfCopiesOf), or null when they are not kept. */
export async function shelfIdHolding(base: string, file: Blob): Promise<string | null> {
  const db = await library();
  let bytes: ArrayBuffer | null = null;
  for (const copy of await shelfCopiesOf(base)) {
    const kept = await db.get('books', bookData(copy.id));
    if (!isBytes(kept)) continue;
    bytes ??= await file.arrayBuffer();
    if (sameBytes(kept as ArrayBuffer, bytes)) return copy.id;
  }
  return null;
}

async function shelfIdFor(base: string, bytes: ArrayBuffer): Promise<string> {
  const db = await library();
  for (let copy = 1; ; copy += 1) {
    const id = copy === 1 ? base : `${base}\n${copy}`;
    const kept = await db.get('books', bookData(id));
    if (kept === undefined || sameBytes(kept as ArrayBuffer, bytes)) return id;
  }
}

function sameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  // A plain loop, not a call for each of a book's millions of bytes.
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

async function putBook(entry: ShelfBook, bytes: ArrayBuffer, stillOpen: () => boolean): Promise<void> {
  await changeBooks(async (store) => {
    const shelf = await store.get(SHELF);
    const all: ShelfBook[] = Array.isArray(shelf) ? shelf : [];
    const before = all.find((b) => b.id === entry.id);
    const rest = all.filter((b) => b.id !== entry.id);
    // Books opened after this one, while its bytes were read, stay before it.
    const kept = withinShelf(lastOpenFirst([withHistory(entry, before), ...noneAfter(rest, Date.now(), entry.openedAt)]));
    if (!(await store.getKey(bookData(entry.id)))) queued(store.put(bytes, bookData(entry.id)));
    for (const dropped of all.filter((b) => !kept.some((k) => k.id === b.id))) {
      queued(store.delete(bookData(dropped.id)));
      queued(store.delete(bookWordCounts(dropped.id)));
      queued(store.delete(bookRead(dropped.id)));
    }
    queued(store.put(kept, SHELF));
    if (stillOpen()) queued(store.put(entry.id, OPEN_BOOK));
    // The book is on the shelf now: the earlier version's copy is not needed.
    queued(store.delete(LEGACY_BOOK));
    queued(store.delete(LEGACY_DATA));
  });
}

/** The entry, with what the shelf knew of the book before: its first opening, or now when it is new. */
function withHistory(entry: ShelfBook, before: ShelfBook | undefined): ShelfBook {
  if (!before) return { ...entry, firstOpenedAt: entry.openedAt };
  const history: Partial<ShelfBook> = {};
  for (const key of KEPT_ON_REOPENING) if (before[key] !== undefined) Object.assign(history, { [key]: before[key] });
  return { ...entry, ...history };
}

/**
 * Remember how much of a shelf book the reader knew at its first opening. Only for a book whose first opening the
 * shelf saw (firstOpenedAt), and only once. Returns whether it was kept.
 */
export async function saveBookStart(id: string, start: BookStart): Promise<boolean> {
  return changeBooks(async (store) => {
    const shelf = await store.get(SHELF);
    const books: ShelfBook[] = Array.isArray(shelf) ? shelf : [];
    const book = books.find((b) => b.id === id);
    const kept = book !== undefined && book.firstOpenedAt !== undefined && book.start === undefined;
    if (kept) queued(store.put(books.map((b) => (b.id === id ? { ...b, start } : b)), SHELF));
    return kept;
  });
}

/** A shelf book's words with how often each occurs, as the read of it in `language` found them. */
interface KeptWordCounts {
  language: string;
  words: [string, number][];
  /** For a book read only to be compared on the start page, never opened: the code that split it into words (app/this-version.ts, splittingCode). */
  comparedBy?: string;
}

/** Keep how often each word of shelf book `id` occurs, so that Practice can put the reader's most frequent words first with no book open. */
export async function saveBookWords(id: string, language: string, words: ReadonlyMap<string, number>): Promise<void> {
  const kept: KeptWordCounts = { language, words: [...words] };
  await (await library()).put('books', kept, bookWordCounts(id));
}

/**
 * The words of each shelf book read in `language`, by the book's id, with how often each occurs there; books whose
 * words were never read are left out.
 */
export async function bookWordsOf(language: string): Promise<Map<string, Map<string, number>>> {
  const db = await library();
  const shelf = await db.get('books', SHELF);
  const books: ShelfBook[] = Array.isArray(shelf) ? shelf : [];
  const found = new Map<string, Map<string, number>>();
  for (const book of books.filter((b) => b.language === language)) {
    const kept = (await db.get('books', bookWordCounts(book.id))) as KeptWordCounts | undefined;
    if (kept?.language === language && kept.comparedBy === undefined && Array.isArray(kept.words)) found.set(book.id, new Map(kept.words));
  }
  return found;
}

/**
 * The word counts kept for a book the start page compares, by its id (a starter's too, which is on no shelf); null when
 * it is to be read: never counted in this language, or counted for the start page by another `version` of the app,
 * which may count differently. The counts of a book that was opened hold whatever the version: opening it counts it again.
 */
export async function startPageWords(id: string, language: string, version: string): Promise<Map<string, number> | null> {
  const kept = (await (await library()).get('books', bookWordCounts(id))) as KeptWordCounts | undefined;
  if (kept?.language !== language || !Array.isArray(kept.words)) return null;
  return kept.comparedBy === undefined || kept.comparedBy === version ? new Map(kept.words) : null;
}

/** The start of a starter book's id on the start page: it is on no shelf until it is opened. */
export const STARTER_ID = 'starter:';

/** Keep the counts of a book read for the start page only; those made when a book was opened stay, and a book taken off the shelf meanwhile leaves none. */
export async function saveStartPageWords(id: string, language: string, words: ReadonlyMap<string, number>, version: string): Promise<void> {
  await changeBooks(async (store) => {
    const kept = (await store.get(bookWordCounts(id))) as KeptWordCounts | undefined;
    const there = id.startsWith(STARTER_ID) || (await store.getKey(bookData(id))) !== undefined;
    if (there && (kept?.language !== language || kept.comparedBy !== undefined)) queued(store.put({ language, words: [...words], comparedBy: version }, bookWordCounts(id)));
  });
}

/** A shelf book's read as kept (book-read.ts), with what it was made for and about how many bytes it takes. */
export interface ShelfBookRead {
  /** The code that splits text into words, the browser, the language and its word splitting (app/keep-book-reads.ts): used again only when all are the same. */
  madeFor: string;
  bytes: number;
  read: KeptBookRead;
}

/** The read kept for a shelf book, when it was made for the same (ShelfBookRead.madeFor), else null. */
export async function shelfBookRead(id: string, madeFor: string): Promise<KeptBookRead | null> {
  const kept = (await (await library()).get('books', bookRead(id))) as ShelfBookRead | undefined;
  return kept?.madeFor === madeFor ? kept.read : null;
}

/** Keep a book's read in place of the one before; a book taken off the shelf meanwhile leaves none. */
export async function saveShelfBookRead(id: string, kept: ShelfBookRead): Promise<void> {
  await changeBooks(async (store) => {
    if ((await store.getKey(bookData(id))) !== undefined) queued(store.put(kept, bookRead(id)));
  });
}

export async function dropShelfBookRead(id: string): Promise<void> {
  await (await library()).delete('books', bookRead(id));
}

/** About how many bytes the book's kept read takes; 0 when none is kept. */
export async function shelfBookReadBytes(id: string): Promise<number> {
  return ((await (await library()).get('books', bookRead(id))) as ShelfBookRead | undefined)?.bytes ?? 0;
}

/** Drop every book's read, to make room; how many there were. */
async function dropAllBookReads(): Promise<number> {
  const db = await library();
  const reads = (await db.getAllKeys('books')).filter((key) => key.startsWith(bookRead('')));
  for (const key of reads) await db.delete('books', key);
  return reads.length;
}

/** What app/both-japanese-packs.ts kept, as it was stored. */
export async function loadJapaneseByPack(): Promise<unknown> {
  return (await library()).get('books', JAPANESE_BY_PACK);
}

export async function saveJapaneseByPack(kept: JapaneseByPack): Promise<void> {
  await (await library()).put('books', kept, JAPANESE_BY_PACK);
}

/** Give a shelf book the title the reader chose for it. Returns whether it was on the shelf. */
export async function renameShelfBook(id: string, title: string): Promise<boolean> {
  return changeBooks(async (store, firstMadeAt) => {
    const shelf = await store.get(SHELF);
    const books: ShelfBook[] = Array.isArray(shelf) ? shelf : [];
    const found = books.some((b) => b.id === id && !openedSince(b, firstMadeAt));
    if (found) queued(store.put(books.map((b) => (b.id === id ? { ...b, title } : b)), SHELF));
    return found;
  });
}

/**
 * Give shelf books the language the reader chose for them, by id. Each shelf entry keeps the language its book was kept
 * in, which a later choice in the language menu did not change. Returns whether any changed.
 */
export async function setShelfLanguages(languages: ReadonlyMap<string, string>): Promise<boolean> {
  return changeBooks(async (store, firstMadeAt) => {
    const shelf = await store.get(SHELF);
    const books: ShelfBook[] = Array.isArray(shelf) ? shelf : [];
    const isMeant = (b: ShelfBook) => languages.has(b.id) && !openedSince(b, firstMadeAt);
    const changed = books.some((b) => isMeant(b) && languages.get(b.id) !== b.language);
    if (changed) queued(store.put(books.map((b) => (isMeant(b) ? { ...b, language: languages.get(b.id)! } : b)), SHELF));
    return changed;
  });
}


/**
 * Put books from a backup on the shelf, after the books already there, with
 * their bytes; a book already on the shelf keeps its own entry and bytes.
 * The open book stays as it is, and the shelf keeps no more than it has places for (withinShelf).
 * Returns how many books were added.
 */
export async function addShelfBooks(books: readonly (ShelfBook & { bytes: ArrayBuffer })[]): Promise<number> {
  return changeBooks(async (store) => {
    const stored = await store.get(SHELF);
    const shelf: ShelfBook[] = Array.isArray(stored) ? stored : [];
    const known = new Set(shelf.map((b) => b.id));
    const fresh = books.filter((b) => !known.has(b.id) && known.add(b.id));
    const within = new Set(withinShelf([...shelf, ...fresh]).map((b) => b.id));
    const added = fresh.filter((b) => within.has(b.id));
    for (const { bytes, ...entry } of added) {
      queued(store.put(bytes, bookData(entry.id)));
      shelf.push(entry);
    }
    queued(store.put(shelf, SHELF));
    return added.length;
  });
}

/** A shelf book as it was before it was taken off: its entry, its bytes and its place in the list, for an undo. */
export interface RemovedShelfBook {
  entry: ShelfBook;
  bytes: ArrayBuffer;
  index: number;
}

/** The shelf book `id` with its bytes and place, to keep before taking it off; null when it or its bytes are gone. */
export async function shelfBookForUndo(id: string): Promise<RemovedShelfBook | null> {
  const shelf = await shelfBooks();
  const index = shelf.findIndex((b) => b.id === id);
  const bytes = await readAgainIfItFails(async () => (await library()).get('books', bookData(id)));
  return index >= 0 && isBytes(bytes) ? { entry: shelf[index]!, bytes: bytes as ArrayBuffer, index } : null;
}

/** Put a book taken off the shelf back where it was, with its bytes (the undo of removeShelfBook). */
export async function putBackShelfBook({ entry, bytes, index }: RemovedShelfBook): Promise<void> {
  await changeBooks(async (store, firstMadeAt) => {
    const stored = await store.get(SHELF);
    const books: ShelfBook[] = Array.isArray(stored) ? stored : [];
    if (books.some((b) => b.id === entry.id && openedSince(b, firstMadeAt))) return;
    const shelf = books.filter((b) => b.id !== entry.id);
    shelf.splice(Math.min(index, shelf.length), 0, entry);
    queued(store.put(bytes, bookData(entry.id)));
    queued(store.put(withinShelf(shelf), SHELF));
  });
}

/** Take a book off the shelf, with its bytes; it is no longer reopened at the next start. */
export async function removeShelfBook(id: string): Promise<void> {
  await changeBooks(async (store, firstMadeAt) => {
    const shelf = await store.get(SHELF);
    const books: ShelfBook[] = Array.isArray(shelf) ? shelf : [];
    if (books.some((b) => b.id === id && openedSince(b, firstMadeAt))) return;
    queued(store.put(books.filter((b) => b.id !== id), SHELF));
    queued(store.delete(bookData(id)));
    queued(store.delete(bookWordCounts(id)));
    queued(store.delete(bookRead(id)));
    if ((await store.get(OPEN_BOOK)) === id) queued(store.delete(OPEN_BOOK));
  });
}

/**
 * The book `wanted`, kept under that id on the shelf, with its place; without one, the book open when the page was
 * left. Null when the reader closed it, or it is not on the shelf any more. A book kept by a version before the shelf is returned
 * without an id; it moves to the shelf when it is shown (see saveBook).
 */
export async function loadBook(wanted?: string | null): Promise<SavedBook | null> {
  const db = await library();
  const id: unknown = wanted ?? (await db.get('books', OPEN_BOOK));
  if (typeof id === 'string') {
    const entry = (await shelfBooks()).find((b) => b.id === id);
    const file = entry ? await shelfBookFile(id) : null;
    if (!entry || !file) return null;
    const saved: SavedBook = { file, id, language: entry.language, name: entry.name, sectionIndex: entry.sectionIndex, scrollFraction: entry.scrollFraction };
    if (Number.isInteger(entry.textOffset) && entry.textOffset! >= 0) saved.textOffset = entry.textOffset;
    return saved;
  }
  return loadLegacyBook();
}

/** The book kept by versions before the shelf: its place under LEGACY_BOOK, its bytes under LEGACY_DATA, or (earlier still) the File in the place's record. */
async function loadLegacyBook(): Promise<SavedBook | null> {
  const tx = (await library()).transaction('books', 'readonly');
  const [record, bytes] = await Promise.all([tx.store.get(LEGACY_BOOK), tx.store.get(LEGACY_DATA)]);
  await tx.done;
  if (!isLegacyBook(record)) return null;
  const place = { name: record.name, sectionIndex: record.sectionIndex, scrollFraction: record.scrollFraction };
  if (isBytes(bytes)) return { ...place, file: new Blob([bytes], { type: 'application/epub+zip' }) };
  return record.file ? { ...place, file: record.file } : null;
}

/** An ArrayBuffer, also one from another realm (the test database's). */
function isBytes(value: unknown): value is ArrayBuffer {
  return typeof value === 'object' && value !== null && 'byteLength' in value;
}

function isLegacyBook(value: unknown): value is LegacyBook {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && 'name' in value;
}

/**
 * Remember where the reader is in the open book, and how far through its text and its story (when known); does
 * nothing when no book is open.
 */
export async function saveBookPosition(place: PlaceOnShelf): Promise<void> {
  if (isPutAway()) {
    // No time to read the shelf before the page is frozen: the next page puts the place on it. Only with its book named,
    // as another may be open by then.
    if (place.bookId !== undefined) writeStored(PLACE_LEFT_KEY, JSON.stringify(place));
    return;
  }
  await storePlaceLeft();
  await writeBookPosition(place);
}

/** The place to put on the shelf, from a page that was put away before it could: kept in localStorage, which needs no wait. */
const PLACE_LEFT_KEY = 'hilight-place-left';

export interface PlaceOnShelf {
  sectionIndex: number;
  scrollFraction: number;
  /** How far through the book's text, and through its story; null while that is not known. */
  progress: number | null;
  story?: number | null;
  textOffset?: number;
  /** The text of the page there (ShelfBook.pageText); absent when the page there is not shown. */
  pageText?: string;
  bookId?: string;
}

let storingPlaceLeft: Promise<void> | null = null;

/** Put a place left by a page on the shelf, once, before a later one is written or the shelf is read. */
function storePlaceLeft(): Promise<void> {
  storingPlaceLeft ??= putPlaceLeft()
    // The book still opens at its place, which is kept for each book as well (remembered-places.ts).
    .catch((error: unknown) => console.error('[hilight] could not store the place left:', error))
    .finally(() => (storingPlaceLeft = null));
  return storingPlaceLeft;
}

async function putPlaceLeft(): Promise<void> {
  const text = readStored(PLACE_LEFT_KEY);
  if (text === null) return;
  const left = JSON.parse(text) as PlaceOnShelf & { onShelf?: true };
  if (left.onShelf) return;
  await writeBookPosition(left);
  // Another page may have left a later one meanwhile.
  if (readStored(PLACE_LEFT_KEY) === text) writeStored(PLACE_LEFT_KEY, JSON.stringify({ ...left, onShelf: true }));
}

/** A shelf book with the reader's place in it. */
export function leftAt(book: ShelfBook, { sectionIndex, scrollFraction, progress, story = null, textOffset, pageText }: PlaceOnShelf): ShelfBook {
  // The place by its word, or by the fraction alone (at a section's start or end): an old word is dropped. So
  // is how far, when it is not known here yet (the text still being measured): it was the old place's.
  const samePlace = book.sectionIndex === sectionIndex && book.textOffset === textOffset;
  const text = pageText ?? (samePlace ? book.pageText : undefined);
  const { textOffset: _, progress: _progress, story: _story, pageText: _pageText, ...rest } = book;
  return { ...rest, sectionIndex, scrollFraction, ...(textOffset === undefined ? {} : { textOffset }), ...(progress === null ? {} : { progress }), ...(story === null ? {} : { story }), ...(text ? { pageText: text } : {}) };
}

async function writeBookPosition(place: PlaceOnShelf): Promise<void> {
  await changeBooks(async (store, firstMadeAt) => {
    const [open, shelf] = await Promise.all([store.get(OPEN_BOOK), store.get(SHELF)]);
    // The copy named, when the caller knows it: the book kept as open may still be the one before, while the book just
    // opened is not on the shelf yet, and its place went onto that other copy.
    const id = place.bookId ?? open;
    if (typeof id === 'string' && Array.isArray(shelf)) {
      queued(
        store.put(
          shelf.map((b) => {
            if (b.id !== id || openedSince(b, firstMadeAt)) return b;
            return leftAt(b, place);
          }),
          SHELF,
        ),
      );
    }
  });
}

/**
 * No book is reopened at the next start; the shelf keeps its books. `closed`, the id of the book the reader closed, is
 * from then on the one they had open last, also when another was opened in another tab meanwhile.
 */
export async function clearBook(closed: string | null = null, at = Date.now()): Promise<void> {
  await changeBooks(async (store, firstMadeAt) => {
    // Another book is open by now, in a page opened anew: that one is not closed.
    if (firstMadeAt !== null && (await store.get(OPEN_BOOK)) !== (closed ?? undefined)) return;
    const shelf = closed === null ? undefined : await store.get(SHELF);
    if (Array.isArray(shelf)) queued(store.put(openLast(shelf, closed!, at), SHELF));
    queued(store.delete(OPEN_BOOK));
    queued(store.delete(LEGACY_BOOK));
    queued(store.delete(LEGACY_DATA));
  });
}

/** The shelf with book `id` as the one the reader had open last, at `at`. */
export function openLast(books: readonly ShelfBook[], id: string, at: number): ShelfBook[] {
  const closed = books.find((book) => book.id === id);
  if (!closed) return [...books];
  return lastOpenFirst([{ ...closed, openedAt: at }, ...noneAfter(books.filter((book) => book !== closed), at)]);
}
