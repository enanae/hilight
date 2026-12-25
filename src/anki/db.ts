/**
 * What HiLight last wrote on each Anki card, in an IndexedDB database of its own (kept-cards.ts says what for). Not in
 * a backup: a device without it writes every card as new, which Anki takes as a change of text and nothing more.
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { open } from '../vocab/db';
import type { AnkiCard } from './package';

export interface KeptCard extends AnkiCard {
  language: string;
}

interface AnkiSchema extends DBSchema {
  cards: {
    key: string;
    value: KeptCard;
    indexes: { by_language: string };
  };
}

let ankiDb: Promise<IDBPDatabase<AnkiSchema>> | null = null;

function database(): Promise<IDBPDatabase<AnkiSchema>> {
  ankiDb ??= open<AnkiSchema>(
    'hilight-anki',
    1,
    (db) => {
      if (db.objectStoreNames.contains('cards')) return;
      db.createObjectStore('cards', { keyPath: 'guid' }).createIndex('by_language', 'language');
    },
    () => (ankiDb = null),
    ['cards'],
  ).catch((error: unknown) => {
    ankiDb = null;
    throw error;
  });
  return ankiDb;
}

export async function getKeptCards(language: string): Promise<KeptCard[]> {
  return (await database()).getAllFromIndex('cards', 'by_language', language);
}

export async function putKeptCards(cards: readonly KeptCard[]): Promise<void> {
  const tx = (await database()).transaction('cards', 'readwrite');
  await Promise.all([...cards.map((card) => tx.store.put(card)), tx.done]);
}

/** Close the connection so that the next call reopens it, for tests. */
export async function closeAnkiDatabase(): Promise<void> {
  const pending = ankiDb;
  ankiDb = null;
  (await pending?.catch(() => null))?.close();
}
