/**
 * The parts of an Anki collection that are the same for every export: its tables, its settings, and how a HiLight card
 * looks. The words themselves are in package.ts. Names and shapes are Anki's (its schema 11).
 */
import type { SqliteValue } from './sqlite-file';

export const SCHEMA = {
  col: 'CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null)',
  notes: 'CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null)',
  cards: 'CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null)',
  revlog: 'CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null)',
  graves: 'CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null)',
} as const;

const SCHEMA_VERSION = 11;

/** A note's fields, in the order package.ts gives their texts. */
const FIELDS = ['Word', 'Reading', 'Definition', 'Sentence', 'Note', 'Book', 'Sentence first'];

/**
 * When the look below last changed, in seconds since 1970. Anki takes a newer look in place of an older one, so raise
 * it with every change to FRONT, BACK or CSS, and with no other.
 */
const LOOK_CHANGED = 1_798_156_800;

const word = '<div class="word">{{Word}}</div>';
const sentence = '<div class="sentence">{{Sentence}}</div>';
const FRONT = `{{#Sentence first}}${sentence}{{/Sentence first}}{{^Sentence first}}${word}{{/Sentence first}}`;
/** Under the front: the word where the front was its sentence, what it means, and the sentence where the front was the word. */
const BACK = [
  '{{FrontSide}}<hr id="answer">',
  `{{#Sentence first}}${word}{{/Sentence first}}`,
  '{{#Reading}}<div class="reading">{{Reading}}</div>{{/Reading}}',
  '{{#Definition}}<div class="definition" lang="en" dir="ltr">{{Definition}}</div>{{/Definition}}',
  `{{^Sentence first}}{{#Sentence}}${sentence}{{/Sentence}}{{/Sentence first}}`,
  '{{#Note}}<div class="note" dir="auto">{{Note}}</div>{{/Note}}',
  '{{#Book}}<div class="book">{{Book}}</div>{{/Book}}',
].join('\n');
/** No colour of its own but the word's highlight, so that the card follows Anki's light and dark looks. */
const CSS = `.card { font-family: Georgia, "Times New Roman", serif; font-size: 22px; line-height: 1.5; text-align: center; }
.word { font-size: 34px; }
.reading, .book { font-size: 17px; opacity: 0.7; }
.definition { margin: 0.6em 0; font-family: system-ui, sans-serif; }
.sentence { margin: 0.6em 0; }
.sentence b { font-weight: inherit; border-radius: 3px; background: rgba(255, 193, 7, 0.4); }
.note { margin: 0.6em 0; font-family: system-ui, sans-serif; font-size: 18px; white-space: pre-line; }`;

interface CollectionOf {
  deckId: number;
  kindId: number;
  name: string;
  language: string;
  rtl: boolean;
  now: number;
}

/** The one row of the table `col`: settings, the kind of card, and the decks. */
export function collectionRow({ deckId, kindId, name, language, rtl, now }: CollectionOf): SqliteValue[] {
  const settings = { curDeck: 1, activeDecks: [1], curModel: String(kindId), nextPos: 1, sortType: 'noteFld', sortBackwards: false, addToCur: true, collapseTime: 1200, dueCounts: true, estTimes: true, newSpread: 0, timeLim: 0 };
  const decks = { 1: deckOf(1, 'Default', now), [deckId]: deckOf(deckId, name, now) };
  const kinds = { [kindId]: cardKind({ kindId, deckId, name, language, rtl }) };
  return [null, dayStart(now), now, now, SCHEMA_VERSION, 0, 0, 0, ...[settings, kinds, decks, { 1: STUDY_OPTIONS }, {}].map((part) => JSON.stringify(part))];
}

function cardKind({ kindId, deckId, name, language, rtl }: Omit<CollectionOf, 'now'>): object {
  // The language is said on the card, so that Chinese and Japanese characters are each drawn in their own shapes.
  const inLanguage = (html: string) => `<div lang="${language}" dir="${rtl ? 'rtl' : 'ltr'}">${html}</div>`;
  return {
    id: kindId,
    name,
    type: 0,
    mod: LOOK_CHANGED,
    usn: 0,
    sortf: 0,
    did: deckId,
    tmpls: [{ name: 'Card 1', ord: 0, qfmt: inLanguage(FRONT), afmt: inLanguage(BACK), bqfmt: '', bafmt: '', did: null }],
    flds: FIELDS.map((field, ord) => ({ name: field, ord, sticky: false, rtl: rtl && ord < 6 && ord !== 2, font: 'Arial', size: 20, media: [] })),
    css: CSS,
    latexPre: '',
    latexPost: '',
    tags: [],
    vers: [],
    req: [[0, 'any', [0, 3]]],
  };
}

function deckOf(id: number, name: string, now: number): object {
  const none = [0, 0];
  return { id, name, mod: Math.floor(now / 1000), usn: 0, desc: '', dyn: 0, conf: 1, collapsed: false, extendNew: 10, extendRev: 50, newToday: none, revToday: none, lrnToday: none, timeToday: none };
}

/** Anki's own study settings. A reader who has Anki keeps theirs: an import without them asks for none of these. */
const STUDY_OPTIONS = {
  id: 1,
  name: 'Default',
  mod: 0,
  usn: 0,
  maxTaken: 60,
  autoplay: true,
  replayq: true,
  timer: 0,
  new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20, separate: true },
  rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 200 },
  lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 },
};

/** When the collection's days are counted from, in seconds: the start of today. */
function dayStart(now: number): number {
  return Math.floor(new Date(now).setHours(4, 0, 0, 0) / 1000);
}
