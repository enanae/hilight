/** What a backup file holds, and why a file is refused. */
import type { SavedPhrase } from '../phrases/store';
import type { Picks } from '../vocab/newer-wins';
import type { NoteRow } from '../notes/store';
import type { LookedUpForms } from '../phrases/looked-up';
import type { VocabRow } from '../types';
import type { Lookups, PracticeRecords } from './backup-records';
import type { BackupBook } from './backup-books';
import type { BackupCheck } from './backup-check';
import { appLanguage } from './state';

export interface Backup {
  app: 'hilight';
  backup: 1;
  /** ISO date and time. */
  created: string;
  /** The kind of device it was saved on (device-kind.ts), shown before it is opened (story KW3). Absent from older files. */
  device?: string;
  words: VocabRow[];
  /** Saved phrases. Absent from backups made before phrases existed. */
  phrases: SavedPhrase[];
  /** Where each word was last looked up, per language. Absent from backups made before this was kept. */
  lookups?: Lookups;
  /** The dictionary forms found by looking words up, where they decide which level a word shows (backup-looked-up.ts). Absent likewise. */
  lookedUpForms?: LookedUpForms;
  /** Each word's place in practice, per language. Absent likewise. */
  practice?: PracticeRecords;
  /** The places of saved phrases in practice, per language, by phrase id. Absent likewise. */
  phrasePractice?: PracticeRecords;
  /** Notes on words, by language and the word they are kept under. Absent likewise. Notes on phrases are in their rows. */
  notes?: NoteRow[];
  /** The books on the shelf with their bytes; only in a backup made for moving (see backup-books.ts). */
  books?: BackupBook[];
  /** Setting name (see SETTINGS) to its cleaned value. */
  settings: Record<string, unknown>;
  /** Some saved words, phrases or notes could not be read as the file was made, and are not in it. Absent when all were. */
  notWhole?: true;
  /** Counts and a hash of the rest, added as the file is saved (backup-check.ts). Absent from older files. */
  check?: BackupCheck;
}

export interface BackupOptions {
  /** Hold the books on the shelf too, for moving to a place that has none of them (the Home Screen app). */
  withBooks?: boolean;
}

export interface RestoreSummary {
  /** 'words' for an older word list, which holds nothing else. */
  kind: 'backup' | 'words';
  /** Words the file gave a level: new here, or changed later in the file than here (story KW1). */
  words: number;
  languages: number;
  /** Words the file held another level for that changed later here: they stay as they are. Absent counts as none. */
  kept?: number;
  phrases: number;
  /** Notes on words taken from the file (new, or joined to a note here); absent counts as none. */
  notes?: number;
  /** Words whose last lookup came from the file. */
  lookups: number;
  /** Books put on the shelf from the file; absent counts as none. */
  books?: number;
  /** The titles of the file's books not put on the shelf, which keeps SHELF_MAX books only; absent counts as none. */
  booksLeft?: string[];
  /** Practice records taken from the file (those of words in phrases included). */
  practice: number;
  corrections: number;
  /** Settings the file changed here (one with the same value here is not counted). */
  settings: number;
  /** Those of them the reader knows by name, as the notice names them (R22, stefan-6); absent counts as none. */
  settingNames?: string[];
  /** Places in books, chapters read and other records the file changed, named apart from settings (D-025). */
  recordNames?: string[];
  /** Something written only takes effect when the page is loaded again. */
  reload: boolean;
  /** The language the file chose, when it differs from the one in use: it takes effect on a reload, or when switched to (see restoreBackupFile). */
  language?: string;
  /** The file held custom dictionary addresses, which a restore leaves out. */
  dictionariesSkipped: boolean;
  /** The language whose words were replaced with the file's (story KW9), when the reader chose Replace. */
  replaced?: string;
}

/**
 * The reader's answer to a backup's preview: add from it, with their picks in the list of words with another level
 * (language to picks, KW10), or replace one language's words with it (KW9).
 */
export type CopyAnswer = { kind: 'add'; picks?: ReadonlyMap<string, Picks> } | { kind: 'replace'; language: string };

/** Thrown for a file that is not a backup or a word list; the message is for the reader. */
export class BackupError extends Error {}

export const NOT_A_BACKUP = 'That file is not a HiLight backup or word list. A HiLight backup is a file whose name starts with “HiLight words”. To import words from an Anki file, choose the file with “Open a book” on the Home page.';

/** For a backup whose seal does not match, or cut short before its end: a download or sync that stopped, or changed by hand. */
export const DAMAGED_BACKUP = 'That backup file is incomplete or was changed after it was saved, so nothing was restored. Try another copy of it.';

/** For a backup made by a version of HiLight that writes them differently. */
export const NEWER_BACKUP = 'That backup was made by a newer version of HiLight, so nothing was restored. Reload this page to get the newest version, then open the backup again.';

/** For a word list, or a backup, with nothing in it that HiLight can read. */
export const NOTHING_TO_RESTORE = { words: 'That word list holds no words that HiLight can read, so nothing was added.', backup: 'That backup holds nothing that HiLight can read, so nothing was restored.' } as const;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** A code of the app's language list ('nb', not 'no'). */
export const isLanguage = (value: unknown): value is string => typeof value === 'string' && appLanguage(value) === value;
