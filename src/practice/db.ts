/**
 * Every word's and phrase's place in practice (store.ts), in a database of its own, one row each. Kept in
 * localStorage before 22 Dec 2026, as one text with every word ever practised: an answer rewrote all of it, each
 * screen that asked about one word read all of it, and it took of the little room a browser gives a site there.
 * Here an answer writes one row.
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { againWhenShown } from '../put-away';
import { DatabaseBlockedError, DatabaseTimeoutError, open, queued } from '../vocab/db';
import type { PracticeRecord } from './schedule';

/** The words' records, and the phrases' (by phrase id, its words joined by a space). */
export type RecordStore = 'words' | 'phrases';
export const RECORD_STORES: readonly RecordStore[] = ['words', 'phrases'];

/** A record as stored: its step under its stored code (storedStep in steps.ts). */
export interface PracticeRow {
  language: string;
  word: string;
  record: PracticeRecord;
}

/** A row to store, or, with no record, to remove. */
export interface RowChange extends Omit<PracticeRow, 'record'> {
  store: RecordStore;
  record: PracticeRecord | undefined;
}

interface PracticeSchema extends DBSchema {
  words: { key: [string, string]; value: PracticeRow };
  phrases: { key: [string, string]; value: PracticeRow };
}

let practiceDb: Promise<IDBPDatabase<PracticeSchema>> | null = null;

function practice(): Promise<IDBPDatabase<PracticeSchema>> {
  practiceDb ??= open<PracticeSchema>(
    'hilight-practice',
    1,
    (db) => {
      for (const store of RECORD_STORES) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: ['language', 'word'] });
    },
    () => (practiceDb = null),
    ['words', 'phrases'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) practiceDb = null;
    throw error;
  });
  return practiceDb;
}

/** Rows as a backup file holds them: by language, then by word. */
export function rowsByLanguage(rows: readonly PracticeRow[]): Record<string, Record<string, PracticeRecord>> {
  const found: Record<string, Record<string, PracticeRecord>> = Object.create(null);
  for (const { language, word, record } of rows) (found[language] ??= Object.create(null) as Record<string, PracticeRecord>)[word] = record;
  return found;
}

/** Every stored row of both stores. */
export async function getPracticeRows(): Promise<Record<RecordStore, PracticeRow[]>> {
  const tx = (await practice()).transaction(['words', 'phrases'], 'readonly');
  const [words, phrases] = await Promise.all([tx.objectStore('words').getAll(), tx.objectStore('phrases').getAll()]);
  return { words, phrases };
}

/** How many rows are put before the page gets a turn: a backup or the move from localStorage may bring thousands. */
const ROWS_AT_ONCE = 200;

/** Store and remove these rows, in one transaction. */
export function writePracticeRows(changes: readonly RowChange[]): Promise<void> {
  return againWhenShown(() => writeRows(changes));
}

async function writeRows(changes: readonly RowChange[]): Promise<void> {
  const tx = (await practice()).transaction(['words', 'phrases'], 'readwrite');
  queued(tx.done);
  for (const [i, { store, language, word, record }] of changes.entries()) {
    const rows = tx.objectStore(store);
    const request: Promise<unknown> = record ? rows.put({ language, word, record }) : rows.delete([language, word]);
    // The transaction stays open while the request waited for is its own.
    if ((i + 1) % ROWS_AT_ONCE === 0) await request;
    else queued(request);
  }
  // All of it is handed over: the browser finishes it without the page (vocab/db.ts, finished).
  tx.commit?.();
  await tx.done;
}
