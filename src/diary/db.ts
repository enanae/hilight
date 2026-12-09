/**
 * The reading diary's sittings (sittings.ts), in their own IndexedDB database, one row per sitting. Kept in
 * localStorage before R22, where with hundreds of sittings it took most of the room a browser gives a site there
 * (Safari: about 5 MB for everything in localStorage; Mats's diary alone was 925,000 characters), and every note of
 * the reading rewrote all of it. Here a change writes only the sittings that changed.
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { DatabaseBlockedError, DatabaseTimeoutError, open } from '../vocab/db';
import type { Sitting } from './sittings';

interface DiarySchema extends DBSchema {
  sittings: { key: string; value: Sitting };
}

let diaryDb: Promise<IDBPDatabase<DiarySchema>> | null = null;

function diary(): Promise<IDBPDatabase<DiarySchema>> {
  diaryDb ??= open<DiarySchema>(
    'hilight-diary',
    1,
    (db) => {
      if (!db.objectStoreNames.contains('sittings')) db.createObjectStore('sittings', { keyPath: 'id' });
    },
    () => (diaryDb = null),
    ['sittings'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) diaryDb = null;
    throw error;
  });
  return diaryDb;
}

/** Close the connection so the next call reopens it. For tests that replace the database. */
export async function closeDiaryDatabase(): Promise<void> {
  const pending = diaryDb;
  diaryDb = null;
  (await pending?.catch(() => null))?.close();
}

/** Every stored sitting, in no order. */
export async function getSittings(): Promise<Sitting[]> {
  return (await diary()).getAll('sittings');
}

/** Store these sittings and remove those ids, in one transaction. */
export async function writeSittingRows(put: readonly Sitting[], removed: readonly string[]): Promise<void> {
  if (put.length === 0 && removed.length === 0) return;
  const tx = (await diary()).transaction('sittings', 'readwrite');
  await Promise.all([...put.map((s) => tx.store.put(s)), ...removed.map((id) => tx.store.delete(id)), tx.done]);
}
