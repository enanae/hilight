/**
 * A backup is added whole though HiLight is closed in the middle (docs/keeping-words-safe.md, threat 10). Its parts are
 * kept in databases of their own, so no single write can hold them all: closed between two of them, HiLight had the
 * reader's words and not their practice records, and nothing said so (red team, 26 Dec 2026). So the backup file, the
 * reader's answer and the levels from before are kept here until everything is in. At the next start
 * (restore-backup.ts, finishBackup) it is added again from the beginning, which adds nothing twice.
 *
 * A mark says that a backup is being added. It is a stored value, read at every start without opening a database, and is
 * there also when the device has no room for the file. A browser writes stored values to the device some seconds later,
 * so a browser closed at once forgets the newest: the mark is in the database too, and that one is believed.
 */
import type { DBSchema, IDBPDatabase } from 'idb';
import { DatabaseBlockedError, DatabaseTimeoutError, open } from '../vocab/db';
import { readStored, removeStored, writeStored } from '../storage';
import type { Level } from '../types';
import type { CopyAnswer } from './backup-format';

export const BACKUP_UNDER_WAY_KEY = 'hilight-backup-under-way';
/** Added when the reader chose the backup, and once more at the next start; after that the reader is told instead. */
const MOST_TRIES = 2;
/** How long to wait for another tab that is adding a backup. */
const OTHER_TAB_MS = 1000;

/** Each language's saved words: word to level and the date it was set. */
export type SavedLevels = Map<string, Map<string, { level: Level; changed?: number }>>;

export interface BackupUnderWay {
  file: File;
  answer?: CopyAnswer;
  /** The levels from before any of it was added, for Undo. */
  before: SavedLevels;
}

/** `added`: everything is in, and only the kept file is left to delete. */
interface Mark {
  at: number;
  tries: number;
  added?: true;
}

/** The file is kept as its bytes, as books are (vocab/db.ts). */
type Row = Omit<BackupUnderWay, 'file'> & { at: number; name: string; bytes: ArrayBuffer };

interface UnderWaySchema extends DBSchema {
  backup: { key: string; value: Row };
  mark: { key: string; value: Mark };
}

/** The one row of each store: one backup is added at a time. */
const ROW = 'now';

let underWayDb: Promise<IDBPDatabase<UnderWaySchema>> | null = null;

function underWay(): Promise<IDBPDatabase<UnderWaySchema>> {
  underWayDb ??= open<UnderWaySchema>(
    'hilight-backup-under-way',
    1,
    (db) => {
      if (!db.objectStoreNames.contains('backup')) db.createObjectStore('backup');
      if (!db.objectStoreNames.contains('mark')) db.createObjectStore('mark');
    },
    () => (underWayDb = null),
    ['backup', 'mark'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) underWayDb = null;
    throw error;
  });
  return underWayDb;
}

function readMark(): Mark | null {
  try {
    const mark = JSON.parse(readStored(BACKUP_UNDER_WAY_KEY) ?? 'null') as Partial<Mark> | null;
    return typeof mark?.at === 'number' && typeof mark.tries === 'number' ? (mark as Mark) : null;
  } catch {
    return null;
  }
}

/** Write the mark in both places. Resolves to whether the database has it. */
async function writeMark(mark: Mark): Promise<boolean> {
  writeStored(BACKUP_UNDER_WAY_KEY, JSON.stringify(mark));
  try {
    await (await underWay()).put('mark', mark, ROW);
    return true;
  } catch (error) {
    console.warn('[backup] the mark of the backup being added could not be kept:', error);
    return false;
  }
}

/** The mark in the database, unless the stored value is of another backup, whose mark the database had no room for. */
async function newestMark(): Promise<Mark | null> {
  const stored = readMark();
  const kept = await underWay().then((db) => db.get('mark', ROW)).catch(() => undefined);
  return kept && (!stored || stored.at === kept.at) ? kept : stored;
}

/** Whether HiLight was closed before a backup was added, or before what was kept of it was deleted. */
export const backupLeftUnderWay = (): boolean => readMark() !== null;

/** Whether a backup was ever kept on this device, so that its mark in the database is worth reading at this start. */
export async function backupOnceKept(): Promise<boolean> {
  const databases = (await indexedDB.databases?.().catch(() => [])) ?? [];
  return databases.some(({ name }) => name === BACKUP_UNDER_WAY_KEY);
}

/** Keep the backup until `backupAdded`. With no room for it, only the mark is kept, so that the next start can say so. */
export async function keepBackupUnderWay({ file, ...backup }: BackupUnderWay): Promise<void> {
  const at = Date.now();
  await writeMark({ at, tries: 1 });
  try {
    const bytes = await file.arrayBuffer();
    await (await underWay()).put('backup', { ...backup, at, name: file.name, bytes }, ROW);
  } catch (error) {
    console.warn('[backup] the backup being added could not be kept:', error);
  }
}

/** Everything is in, or nothing is to be tried again: what was kept is deleted, now or at the next start. */
export async function backupAdded(): Promise<void> {
  const mark = await newestMark();
  if (!mark) return;
  const marked = await writeMark({ ...mark, added: true });
  try {
    await (await underWay()).clear('backup');
  } catch {
    // The mark stays, and the next start deletes it.
    return;
  }
  if (marked) removeStored(BACKUP_UNDER_WAY_KEY);
}

/**
 * The backup to go on with at this start, counted as one more try; 'lost' when there is none to go on with, though not
 * all of it was added; null when nothing was left under way.
 */
export async function takeUpBackup(): Promise<(BackupUnderWay & { at: number }) | 'lost' | null> {
  const mark = await newestMark();
  if (!mark) return null;
  if (mark.added) {
    if (backupLeftUnderWay()) await backupAdded();
    return null;
  }
  if (mark.tries >= MOST_TRIES) return 'lost';
  await writeMark({ ...mark, tries: mark.tries + 1 });
  try {
    const kept = await (await underWay()).get('backup', ROW);
    if (kept?.at !== mark.at) return 'lost';
    const { bytes, name, ...backup } = kept;
    return { ...backup, file: new File([bytes], name) };
  } catch {
    return 'lost';
  }
}

/**
 * Do `work` while no other tab adds a backup. After a wait for the other tab, `work` is done all the same, or not at
 * all with `orLeaveIt`.
 */
export async function addingAlone(work: () => Promise<void>, { orLeaveIt = false } = {}): Promise<void> {
  if (!navigator.locks) return work();
  let begun = false;
  const begin = () => {
    begun = true;
    return work();
  };
  try {
    await navigator.locks.request(BACKUP_UNDER_WAY_KEY, { signal: AbortSignal.timeout(OTHER_TAB_MS) }, begin);
  } catch (error) {
    if (begun) throw error;
    if (!orLeaveIt) await work();
  }
}
