/**
 * Notes on words: their own IndexedDB database, apart from `hilight-vocab`,
 * `hilight-library` and `hilight-phrases`, so that their versions and stores
 * stay as they were. One store, keyed by language and the word the note
 * belongs to (its dictionary form, see store.ts). A phrase's note is kept in
 * the phrase's own row (src/phrases/db.ts), not here.
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { DatabaseBlockedError, DatabaseTimeoutError, open, readAgainIfItFails } from '../vocab/db';

/** A note on a word. */
export interface NoteRow {
  language: string;
  /** The word the note belongs to: its dictionary form where one is known. */
  word: string;
  /** The reader's text, never empty. */
  text: string;
  /** When it was last written, as an ISO date and time. */
  updated: string;
}

interface NoteSchema extends DBSchema {
  notes: {
    key: [string, string];
    value: NoteRow;
    indexes: { by_language: string };
  };
}

let noteDb: Promise<IDBPDatabase<NoteSchema>> | null = null;

function notes(): Promise<IDBPDatabase<NoteSchema>> {
  noteDb ??= open<NoteSchema>(
    'hilight-notes',
    1,
    (db) => {
      if (db.objectStoreNames.contains('notes')) return;
      const store = db.createObjectStore('notes', { keyPath: ['language', 'word'] });
      store.createIndex('by_language', 'language');
    },
    () => (noteDb = null),
    ['notes'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) noteDb = null;
    throw error;
  });
  return noteDb;
}

/** Close the connection so the next call reopens it. For tests that replace the database. */
export async function closeNoteDatabase(): Promise<void> {
  const pending = noteDb;
  noteDb = null;
  (await pending?.catch(() => null))?.close();
}

export async function getNotes(language: string): Promise<NoteRow[]> {
  return readAgainIfItFails(async () => (await notes()).getAllFromIndex('notes', 'by_language', language));
}

/** The notes of every language, for a backup. */
export async function getAllNotes(): Promise<NoteRow[]> {
  return readAgainIfItFails(async () => (await notes()).getAll('notes'));
}

export async function putNotes(rows: NoteRow[]): Promise<void> {
  if (rows.length === 0) return;
  const tx = (await notes()).transaction('notes', 'readwrite');
  await Promise.all([...rows.map((row) => tx.store.put(row)), tx.done]);
}

export async function deleteNotes(language: string, words: string[]): Promise<void> {
  if (words.length === 0) return;
  const tx = (await notes()).transaction('notes', 'readwrite');
  await Promise.all([...words.map((word) => tx.store.delete([language, word])), tx.done]);
}
