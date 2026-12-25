/**
 * An Anki package (.apkg) of one language's words: a zip with an Anki collection, itself an SQLite file
 * (sqlite-file.ts), in the older form every Anki since 2.0 opens, on a computer and on a phone.
 *
 * What makes a second export safe for the reader's progress: a card is known by its `guid`, and the kind of card and
 * the deck by numbers that never change for a language. Anki then updates the cards it has, adds the new ones and keeps
 * when each is due. It takes a card's text only when it was changed later (`changed`) than the text Anki has, so that
 * the reader's own changes in Anki stay until HiLight has something new to say (kept-cards.ts).
 */
import { strToU8, zipSync } from 'fflate';
import { sqliteFile, type SqliteTable } from './sqlite-file';
import { SCHEMA, collectionRow } from './collection';

/** A card's text, one field of an Anki note each. All but `front` are HTML. */
export interface AnkiFields {
  word: string;
  reading: string;
  definition: string;
  /** The sentence with the word in it, in <b>. */
  sentence: string;
  note: string;
  book: string;
  /** What the front shows. */
  front: 'word' | 'sentence';
}

export interface AnkiCard {
  /** Tells the card from every other, in every export. */
  guid: string;
  fields: AnkiFields;
  /** When its text last changed, in milliseconds since 1970. */
  changed: number;
}

export interface AnkiDeck {
  /** The language's code: "es". */
  language: string;
  /** The deck's name in Anki, and its cards' kind: "HiLight Spanish". */
  name: string;
  rtl: boolean;
  /** The cards, in the order Anki introduces them. */
  cards: readonly AnkiCard[];
}

/** What stands between a note's fields. A field may not hold it. */
const FIELD_END = '\u001f';

/** The package's bytes. */
export async function ankiPackage(deck: AnkiDeck, now: number): Promise<Uint8Array> {
  const collection = sqliteFile(await tablesOf(deck, now));
  // Not `zip`: it hands a large file to a worker made from a blob, which the page's Content Security Policy refuses.
  return zipSync({ 'collection.anki2': collection, media: strToU8('{}') });
}

async function tablesOf(deck: AnkiDeck, now: number): Promise<SqliteTable[]> {
  const deckId = languageId(DECK_IDS, deck.language);
  const kindId = languageId(KIND_IDS, deck.language);
  const notes = await Promise.all(
    deck.cards.map(async ({ guid, fields, changed }, i) => {
      const texts = fieldTexts(fields);
      return { rowid: now + i, values: [null, guid, kindId, seconds(changed), -1, '', texts.join(FIELD_END), plainText(texts[0]!), await checksum(texts[0]!), 0, ''] };
    }),
  );
  // Each note has one card: new, never answered, waiting in the order given.
  const cards = notes.map(({ rowid }, i) => ({ rowid, values: [null, rowid, deckId, 0, seconds(now), -1, 0, 0, i + 1, 0, 0, 0, 0, 0, 0, 0, 0, ''] }));
  return [
    { name: 'col', sql: SCHEMA.col, rows: [{ rowid: 1, values: collectionRow({ deckId, kindId, name: deck.name, language: deck.language, rtl: deck.rtl, now }) }] },
    { name: 'notes', sql: SCHEMA.notes, rows: notes },
    { name: 'cards', sql: SCHEMA.cards, rows: cards },
    { name: 'revlog', sql: SCHEMA.revlog, rows: [] },
    { name: 'graves', sql: SCHEMA.graves, rows: [] },
  ];
}

/** The fields in the order collection.ts names them. */
function fieldTexts({ word, reading, definition, sentence, note, book, front }: AnkiFields): string[] {
  // Anki leaves out a card whose front is empty: without a sentence, the word is the front.
  const sentenceFirst = front === 'sentence' && sentence !== '' ? '1' : '';
  return [word, reading, definition, sentence, note, book, sentenceFirst].map((text) => text.replaceAll(FIELD_END, ' '));
}

/** Anki numbers its decks and kinds of card by when they were made, in milliseconds: these are days nobody made one here. */
const DECK_IDS = 1_100_000_000_000;
const KIND_IDS = 1_200_000_000_000;

/** A number for the language that is the same in every export. */
function languageId(from: number, language: string): number {
  let id = 0;
  for (const letter of language) id = (id * 131 + letter.codePointAt(0)!) % 1_000_000_007;
  return from + id;
}

const seconds = (milliseconds: number): number => Math.floor(milliseconds / 1000);

const plainText = (html: string): string => html.replace(/<[^>]*>/gu, '');

/** How Anki finds notes that begin alike: the start of the first field's SHA-1. */
async function checksum(html: string): Promise<number> {
  const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(plainText(html)));
  return new DataView(hash).getUint32(0);
}
