/**
 * A copy of the reader's data from just before each update (docs/keeping-words-safe.md, threat 4). The first time a
 * new version of HiLight starts on a device, before it changes anything, the words, phrases, notes and practice records as stored and
 * every stored value are copied into a database of their own. The last three such copies are kept, and Backups offers
 * to restore each, as a backup file is restored. A one-time fix in a new version that went wrong can so be undone.
 *
 * main.tsx imports update-copy-start.ts right after delete-everything.ts: stored values are copied before any other module reads or
 * changes them, and the copy's database reads start before the app's own writes.
 */
import { signal } from '@preact/signals';
import type { DBSchema, IDBPDatabase } from 'idb';
import { DatabaseBlockedError, DatabaseTimeoutError, open } from '../vocab/db';
import { thisVersion } from './this-version';
import { rowsByLanguage, type PracticeRow } from '../practice/db';

/** The version that last started on this device (this-version.ts). */
export const VERSION_SEEN_KEY = 'hilight-version-seen';
/** How many copies are kept, newest first. */
export const COPIES_KEPT = 3;

export interface UpdateCopy {
  /** When the copy was made, in ms. */
  saved: number;
  /** The version before the update, or '' when an earlier HiLight did not say. */
  from: string;
  /** The version that made the copy as it started. */
  to: string;
  /** A backup file (backup.ts reads it): rows as stored, and every stored value under `storage`. */
  backup: {
    app: 'hilight';
    backup: 1;
    created: string;
    words: unknown[];
    phrases: unknown[];
    notes: unknown[];
    /** The practice records; absent while they were still among the stored values. */
    practice?: unknown;
    phrasePractice?: unknown;
    settings: Record<string, never>;
    storage: Record<string, string>;
  };
}

interface CopySchema extends DBSchema {
  copies: { key: number; value: UpdateCopy };
}

let copyDb: Promise<IDBPDatabase<CopySchema>> | null = null;

function copies(): Promise<IDBPDatabase<CopySchema>> {
  copyDb ??= open<CopySchema>(
    'hilight-copies',
    1,
    (db) => {
      if (!db.objectStoreNames.contains('copies')) db.createObjectStore('copies', { keyPath: 'saved' });
    },
    () => (copyDb = null),
    ['copies'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) copyDb = null;
    throw error;
  });
  return copyDb;
}

/** Every stored value of HiLight's, as it is now. */
function storedValues(): Record<string, string> {
  const values: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('hilight')) values[key] = localStorage.getItem(key) ?? '';
    }
  } catch {
    // Storage refused: nothing to copy.
  }
  return values;
}

/**
 * Every row of a store as it is, or none where the database or store is missing; no database is made. Rejects when the
 * rows are there and cannot be read: a copy without them would pass for a whole one.
 */
function rowsOf(name: string, store: string): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(name);
    } catch {
      resolve([]);
      return;
    }
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onerror = () => (missing ? resolve([]) : reject(request.error));
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(store)) {
        db.close();
        resolve([]);
        return;
      }
      const failed = (error: unknown) => {
        db.close();
        reject(error);
      };
      try {
        const all = db.transaction(store, 'readonly').objectStore(store).getAll();
        all.onsuccess = () => {
          db.close();
          resolve(all.result);
        };
        all.onerror = () => failed(all.error);
      } catch (error) {
        failed(error);
      }
    };
  });
}

/** The copies kept, newest first; none where the database cannot be read. */
export const updateCopies = signal<UpdateCopy[]>([]);

export async function listUpdateCopies(): Promise<UpdateCopy[]> {
  try {
    const all = await (await copies()).getAll('copies');
    updateCopies.value = all.sort((a, b) => b.saved - a.saved);
  } catch {
    updateCopies.value = [];
  }
  return updateCopies.value;
}

/** The practice records as a backup's fields; without them while they are still in localStorage (the copy holds that as it is). */
async function practiceRows(): Promise<{ practice?: unknown; phrasePractice?: unknown }> {
  const [words, phrases] = (await Promise.all([rowsOf('hilight-practice', 'words'), rowsOf('hilight-practice', 'phrases')])) as [PracticeRow[], PracticeRow[]];
  return { ...(words.length > 0 && { practice: rowsByLanguage(words) }), ...(phrases.length > 0 && { phrasePractice: rowsByLanguage(phrases) }) };
}

/**
 * Keep a copy when this version starts for the first time on a device that holds a reader's data; returns the
 * promise of it, or null when there is nothing to copy (the same version as last time, or a new reader). The version
 * is noted as seen once the copy is stored, so a copy that failed is tried at the next start.
 */
export function keepCopyIfUpdated(now = Date.now()): Promise<void> | null {
  const version = thisVersion();
  const values = storedValues();
  const seen = values[VERSION_SEEN_KEY];
  if (seen === version) return null;
  const noteSeen = () => {
    try {
      localStorage.setItem(VERSION_SEEN_KEY, version);
    } catch {
      // Storage refused: the copy is tried again at the next start.
    }
  };
  // A new reader (nothing stored) has nothing to lose.
  if (Object.keys(values).length === 0) {
    noteSeen();
    return null;
  }
  return Promise.all([rowsOf('hilight-vocab', 'words'), rowsOf('hilight-phrases', 'phrases'), rowsOf('hilight-notes', 'notes'), practiceRows()])
    .then(async ([words, phrases, notes, practice]) => {
      // No words yet: only settings, which a reader sets again in a moment. A copy of nothing would only confuse.
      if (words.length + phrases.length + notes.length === 0) {
        noteSeen();
        return;
      }
      const db = await copies();
      const copy: UpdateCopy = {
        saved: now,
        from: seen ?? '',
        to: version,
        backup: { app: 'hilight', backup: 1, created: new Date(now).toISOString(), words, phrases, notes, ...practice, settings: {}, storage: values },
      };
      await db.put('copies', copy);
      const kept = (await db.getAllKeys('copies')).sort((a, b) => b - a);
      for (const old of kept.slice(COPIES_KEPT)) await db.delete('copies', old);
      noteSeen();
    })
    .catch((error: unknown) => {
      // No room or no database: the update goes on without a copy, as before there were copies.
      console.warn('[hilight] no copy was kept before the update:', error);
    });
}
