/**
 * The saved phrases' own IndexedDB database, apart from `hilight-vocab` and
 * `hilight-library` so that their versions and stores stay as they were.
 * One store, keyed by language and the phrase's id (its words, see store.ts).
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { DatabaseBlockedError, DatabaseTimeoutError, open, readAgainIfItFails } from '../vocab/db';
import type { Level } from '../types';

/** A saved phrase. Its words are the reader's word keys (what words are saved under), in order. */
export interface SavedPhrase {
  language: string;
  /** The words joined by a space: the same words in the same order are the same phrase. */
  id: string;
  /** The phrase as printed. */
  text: string;
  /** Its words' saved forms, in order. */
  words: string[];
  /** The machine translation made for it (on saving, or later), or null when there is none yet (labelled Translation). */
  translation: string | null;
  /**
   * Its definition from the dictionary or written by the reader (story PD1), shown before the translation; absent when
   * neither. Older rows have none: their translation is their definition.
   */
  definition?: PhraseDefinition;
  /** The sentence it came from, or null. */
  sentence: string | null;
  /** The title of the book it came from, or null. */
  book: string | null;
  /** Level ids, as for words; unlike a word, a phrase can be saved as Unknown (0): picking any level saves it (story R12). */
  level: Level;
  /** When it was first saved, as an ISO date and time. */
  saved: string;
  /** Other shapes the reader said are the same expression ("Same expression"); absent when none. */
  variants?: PhraseVariant[];
  /** Runs of dictionary forms (joined by a space) the reader said are not the same expression ("Not the same"); absent when none. */
  notSame?: string[];
  /** Places of words set aside as surroundings (aside.ts, a trial); absent when none. */
  aside?: number[];
  /** The reader's note on the phrase; absent when none. */
  note?: string;
  /**
   * The machine translation of the phrase's dictionary form (dictionary-form.ts), made for the list and the phrase's
   * page when that form differs from the words as read ("poder soportar" for "podía soportar"); absent when none.
   */
  formTranslation?: { form: string; text: string };
  /**
   * Whether its translation was read off its sentence's (translate-phrase.ts), or that was tried: phrases saved before
   * 10 Dec were translated alone, word by word ("Remove from the middle"), and are translated again once (fill-in.ts).
   */
  inSentence?: boolean;
}

/** A phrase's definition that is not a machine translation: the dictionary's entry for it, or the reader's own. */
export interface PhraseDefinition {
  text: string;
  from: 'dictionary' | 'yours';
  /** The dictionary entry's own form, which heads the definition ("echar de menos" for "echo de menos"); dictionary only. */
  head?: string;
}

/** Another shape of a saved expression, kept with it: the words matched on the page. */
export interface PhraseVariant {
  /** As printed, from its first word matched to its last. */
  text: string;
  /** The matched words' saved forms, and their dictionary forms, in order. */
  words: string[];
  forms: string[];
  /** The sentence it was found in, or null. */
  sentence: string | null;
  /** When it was kept, as an ISO date and time. */
  added: string;
}

interface PhraseSchema extends DBSchema {
  phrases: {
    key: [string, string];
    value: SavedPhrase;
    indexes: { by_language: string };
  };
}

let phraseDb: Promise<IDBPDatabase<PhraseSchema>> | null = null;

function phrases(): Promise<IDBPDatabase<PhraseSchema>> {
  phraseDb ??= open<PhraseSchema>(
    'hilight-phrases',
    1,
    (db) => {
      if (db.objectStoreNames.contains('phrases')) return;
      const store = db.createObjectStore('phrases', { keyPath: ['language', 'id'] });
      store.createIndex('by_language', 'language');
    },
    () => (phraseDb = null),
    ['phrases'],
  ).catch((error: unknown) => {
    if (!(error instanceof DatabaseBlockedError || error instanceof DatabaseTimeoutError)) phraseDb = null;
    throw error;
  });
  return phraseDb;
}

/** Close the connection so the next call reopens it. For tests that replace the database. */
export async function closePhraseDatabase(): Promise<void> {
  const pending = phraseDb;
  phraseDb = null;
  (await pending?.catch(() => null))?.close();
}

export async function getPhrases(language: string): Promise<SavedPhrase[]> {
  return readAgainIfItFails(async () => (await phrases()).getAllFromIndex('phrases', 'by_language', language));
}

/** The saved phrases of every language, for a backup. */
export async function getAllPhrases(): Promise<SavedPhrase[]> {
  return readAgainIfItFails(async () => (await phrases()).getAll('phrases'));
}

export async function putPhrases(rows: SavedPhrase[]): Promise<void> {
  if (rows.length === 0) return;
  const tx = (await phrases()).transaction('phrases', 'readwrite');
  await Promise.all([...rows.map((row) => tx.store.put(row)), tx.done]);
}

export async function deletePhrases(language: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const tx = (await phrases()).transaction('phrases', 'readwrite');
  await Promise.all([...ids.map((id) => tx.store.delete([language, id])), tx.done]);
}
