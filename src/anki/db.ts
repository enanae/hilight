/**
 * What HiLight last wrote on each Anki card, in an IndexedDB database of its own (kept-cards.ts says what for). Not in
 * a backup: a device without it writes each card with its first date, and Anki then keeps the cards it has.
 */
import { type DBSchema, type IDBPDatabase } from 'idb';
import { open } from '../vocab/db';
import type { AnkiLook } from './collection';
import type { LastCard } from './kept-cards';

export interface KeptCard extends LastCard {
  language: string;
}

interface AnkiSchema extends DBSchema {
  cards: {
    key: string;
    value: KeptCard;
    indexes: { by_language: string };
  };
  /** How each language's cards looked in its last export. */
  looks: { key: string; value: AnkiLook };
}

let ankiDb: Promise<IDBPDatabase<AnkiSchema>> | null = null;

function database(): Promise<IDBPDatabase<AnkiSchema>> {
  ankiDb ??= open<AnkiSchema>(
    'hilight-anki',
    1,
    (db) => {
      if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'guid' }).createIndex('by_language', 'language');
      if (!db.objectStoreNames.contains('looks')) db.createObjectStore('looks');
    },
    () => (ankiDb = null),
    ['cards', 'looks'],
  ).catch((error: unknown) => {
    ankiDb = null;
    throw error;
  });
  return ankiDb;
}

export async function getKeptCards(language: string): Promise<KeptCard[]> {
  return (await database()).getAllFromIndex('cards', 'by_language', language);
}

export async function getKeptLook(language: string): Promise<AnkiLook | undefined> {
  return (await database()).get('looks', language);
}

/** Keep an export: its cards and their look. */
export async function keepExport(language: string, cards: readonly LastCard[], look: AnkiLook): Promise<void> {
  const tx = (await database()).transaction(['cards', 'looks'], 'readwrite');
  const kept = tx.objectStore('cards');
  await Promise.all([...cards.map((card) => kept.put({ ...card, language })), tx.objectStore('looks').put(look, language), tx.done]);
}

/** Keep cards as they are in Anki, those of them that this device has not exported itself. */
export async function keepImported(cards: readonly KeptCard[]): Promise<void> {
  const tx = (await database()).transaction('cards', 'readwrite');
  const keepNew = async (card: KeptCard) => ((await tx.store.getKey(card.guid)) === undefined ? tx.store.put(card) : undefined);
  await Promise.all([...cards.map(keepNew), tx.done]);
}

/** Forget cards kept from an import that was undone. */
export async function forgetImported(guids: readonly string[]): Promise<void> {
  const tx = (await database()).transaction('cards', 'readwrite');
  const forget = async (guid: string) => ((await tx.store.get(guid))?.seen === undefined ? undefined : tx.store.delete(guid));
  await Promise.all([...guids.map(forget), tx.done]);
}

/** Close the connection so that the next call reopens it, for tests. */
export async function closeAnkiDatabase(): Promise<void> {
  const pending = ankiDb;
  ankiDb = null;
  (await pending?.catch(() => null))?.close();
}
