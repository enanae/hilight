/**
 * The notes of an Anki package (.apkg) or of a whole Anki collection (.colpkg), and how long Anki waits before it
 * shows each again. Anki has written the collection in three ways, and all three are still shared:
 *
 * - collection.anki2: Anki 2.0, and what most programs that make decks write (package.ts too).
 * - collection.anki21: Anki 2.1, the same tables.
 * - collection.anki21b: since 2.1.50, packed with zstd, with kinds of note and decks in tables of their own.
 *
 * A package with a newer one also holds a collection.anki2 whose only note asks the reader to update Anki, so the
 * newest one is read.
 */
import { plainText } from './field-text';
import { NotSqliteError, SqliteReader, type SqliteRow } from './sqlite-read';
import { TooLargeError, unpackZstd } from './unpack-zstd';
import { NotZipError, readZipEntry, zipEntries, type ZipEntry } from './zip-entry';

export interface AnkiNote {
  guid: string;
  /** The kind of note (AnkiPackage.kinds). */
  kind: number;
  /** The note's fields as Anki keeps them: HTML, in the order of the kind's fields. */
  fields: string[];
  /**
   * The days Anki waits before it shows the note again, the longest of its cards; 0: never answered, still being learnt,
   * or not remembered by now (daysKnown).
   */
  days: number;
  /** Whether the reader has answered any of its cards. */
  studied: boolean;
  deck: string;
  tags: string[];
  /** When its text last changed, in milliseconds since 1970. */
  changed: number;
}

export interface NoteKind {
  name: string;
  fields: string[];
}

export interface AnkiPackage {
  kinds: Map<number, NoteKind>;
  notes: AnkiNote[];
}

/** Why a file gives no cards. */
export type Unreadable = 'not-anki' | 'damaged' | 'too-large';

export class UnreadableError extends Error {
  readonly why: Unreadable;
  constructor(why: Unreadable, message: string) {
    super(message);
    this.why = why;
  }
}

const NEWEST_FIRST = ['collection.anki21b', 'collection.anki21', 'collection.anki2'];
const PACKED_WITH_ZSTD = 'collection.anki21b';
/** Between a note's fields. */
const FIELD_END = '\u001f';
/** The largest collection read, unpacked: it has to fit in a phone's memory. 100,000 cards with sentences take about 60 MB. */
const MOST_BYTES = 256 * 1024 * 1024;

export async function readAnkiPackage(file: Blob, mostBytes = MOST_BYTES): Promise<AnkiPackage> {
  const collection = await collectionIn(file);
  if (!collection) throw new UnreadableError('not-anki', 'No Anki collection in the file');
  try {
    return packageOf(new SqliteReader(await collectionBytes(file, collection, mostBytes)));
  } catch (error) {
    throw error instanceof TooLargeError ? new UnreadableError('too-large', error.message) : new UnreadableError('damaged', String(error));
  }
}

/** Whether the file is an Anki package, told from the zip's list of contents alone. */
export const isAnkiPackage = async (file: Blob): Promise<boolean> => (await collectionIn(file).catch(() => null)) != null;

async function collectionIn(file: Blob): Promise<ZipEntry | undefined> {
  const entries = await zipEntries(file).catch(async (error: unknown) => {
    // A zip without its end is one whose download stopped.
    if (error instanceof NotZipError && (await file.slice(0, 2).text()) === 'PK') throw new UnreadableError('damaged', error.message);
    return [];
  });
  return NEWEST_FIRST.map((name) => entries.find((entry) => entry.name === name)).find((entry) => entry !== undefined);
}

async function collectionBytes(file: Blob, entry: ZipEntry, mostBytes: number): Promise<Uint8Array> {
  if (entry.size > mostBytes || entry.packed > mostBytes) throw new TooLargeError(entry.size);
  const bytes = await readZipEntry(file, entry);
  return entry.name === PACKED_WITH_ZSTD ? unpackZstd(bytes, mostBytes) : bytes;
}

interface Studied {
  days: number;
  studied: boolean;
  deck: number;
}

function packageOf(collection: SqliteReader): AnkiPackage {
  const settings = [...collection.rows('col')][0];
  if (!settings || !collection.has('notes')) throw new NotSqliteError('No cards in the collection');
  const kinds = collection.has('notetypes') ? kindsOfTables(collection) : kindsOfSettings(settings);
  const decks = collection.has('decks') ? new Map([...collection.rows('decks')].map((row) => [Number(row.id), deckName(String(row.name))])) : decksOfSettings(settings);
  const cards = studiedByNote(collection, (Date.now() / 1000 - Number(settings.crt)) / DAY_SECONDS);
  const notes: AnkiNote[] = [];
  for (const row of collection.rows('notes')) {
    const { days = 0, studied = false, deck = 0 } = cards.get(Number(row.id)) ?? {};
    const fields = String(row.flds).split(FIELD_END).map(shortField);
    notes.push({ guid: String(row.guid), kind: Number(row.mid), fields, days, studied, deck: decks.get(deck) ?? '', tags: String(row.tags).split(' ').filter(Boolean), changed: Number(row.mod) * 1000 });
  }
  return { kinds, notes };
}

/** A field longer than this holds more than a word, a definition or a sentence. */
const LONG_FIELD = 4_000;
/** What of such a field is read at all. */
const MOST_READ = 20_000;
/** A picture written into the field itself, which can be megabytes. */
const PICTURE_DATA = /data:[^"'\s>]*/gu;

/** The field, or the start of its text when it is long: 100,000 cards are kept in memory at once. */
function shortField(html: string): string {
  if (html.length <= LONG_FIELD) return html;
  return plainText(html.replace(PICTURE_DATA, '').slice(0, MOST_READ)).slice(0, LONG_FIELD);
}

const DAY_SECONDS = 24 * 60 * 60;
/** Anki's numbers for a card with days between its showings, and for one the reader or Anki has suspended. */
const REVIEWED = 2;
const SUSPENDED = -1;
/** How often a card was forgotten when Anki suspends it as one that does not stick (its own setting to begin with). */
const LEECH_LAPSES = 8;
/** A card this many waits overdue is remembered about seven times in ten, by the curve Anki reckons with. */
const LONG_OVERDUE = 3;

/**
 * The days between a card's showings, as a sign of how well the word is known; 0 where they say nothing any more: the
 * card is long overdue, in a deck left alone for years, or was forgotten so often that it is suspended.
 */
function daysKnown(card: SqliteRow, today: number): number {
  // Below zero, `ivl` is in seconds: a card still being learnt.
  const days = Math.max(0, Number(card.ivl));
  // A card in a filtered deck keeps the day it was due in `odue`.
  const due = Number(card.odue) || Number(card.due);
  const longOverdue = Number(card.type) === REVIEWED && today - due > LONG_OVERDUE * days;
  const givenUp = Number(card.queue) === SUSPENDED && Number(card.lapses) >= LEECH_LAPSES;
  return longOverdue || givenUp ? 0 : days;
}

/** What Anki knows of each note, from its cards: the one known best tells how well the reader knows the word when they see it. */
function studiedByNote(collection: SqliteReader, today: number): Map<number, Studied> {
  const notes = new Map<number, Studied>();
  for (const card of collection.rows('cards')) {
    const note = Number(card.nid);
    const before = notes.get(note);
    // A card in a filtered deck keeps the deck it came from in `odid`.
    const deck = Number(card.odid) || Number(card.did);
    const days = daysKnown(card, today);
    notes.set(note, { days: Math.max(days, before?.days ?? 0), studied: Number(card.reps) > 0 || Number(card.ivl) > 0 || before?.studied === true, deck: before?.deck ?? deck });
  }
  return notes;
}

function kindsOfTables(collection: SqliteReader): Map<number, NoteKind> {
  const kinds = new Map([...collection.rows('notetypes')].map((row): [number, NoteKind] => [Number(row.id), { name: String(row.name), fields: [] }]));
  for (const field of collection.rows('fields')) {
    // A collection can keep fields of kinds of note that are gone.
    const kind = kinds.get(Number(field.ntid));
    if (kind) kind.fields[Number(field.ord)] = String(field.name);
  }
  return kinds;
}

function kindsOfSettings(settings: SqliteRow): Map<number, NoteKind> {
  const kinds = JSON.parse(String(settings.models ?? '{}')) as Record<string, { name: string; flds: { name: string }[] }>;
  return new Map(Object.entries(kinds).map(([id, { name, flds }]) => [Number(id), { name, fields: flds.map((field) => field.name) }]));
}

function decksOfSettings(settings: SqliteRow): Map<number, string> {
  const decks = JSON.parse(String(settings.decks ?? '{}')) as Record<string, { name: string }>;
  return new Map(Object.entries(decks).map(([id, { name }]) => [Number(id), deckName(name)]));
}

/** Newer collections write a deck inside another with the same mark as between fields. */
const deckName = (name: string): string => name.replaceAll(FIELD_END, '::');
