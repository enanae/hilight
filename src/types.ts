/**
 * The types that cross module boundaries. Each module's own file documents
 * its behaviour; this file fixes the shapes they exchange.
 */

/**
 * How well a word is known: the id of a level (see src/levels/config.ts).
 * 0 unknown, the default, never stored; 2 known; 1, 3, 4, 5 the reader's own
 * levels between them, in an order the reader sets.
 */
export type Level = 0 | 1 | 2 | 3 | 4 | 5;
/** A level a stored word has. */
export type StoredLevel = Exclude<Level, 0>;
export const UNKNOWN = 0 satisfies Level;
/** The reader-defined level of the default configuration ("Learning"). */
export const LEARNING = 1 satisfies Level;
export const KNOWN = 2 satisfies Level;

/** Whether a value is a level id a word can be stored with. */
export function isStoredLevel(value: unknown): value is StoredLevel {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

/** A normalised word and its level, within one language. */
export interface WordLevel {
  word: string;
  level: Level;
}

/** A stored word: one row of the "words" store and of an export file. */
export interface VocabRow {
  language: string;
  word: string;
  level: StoredLevel;
  /** When the level was last set, in milliseconds since 1970; absent for rows saved before this was kept (story VT3). */
  changed?: number;
  /** How HiLight gave the word its level (src/vocab/word-hows.ts); absent when the reader set it, or the row is older: read from Changes then. */
  how?: WordHow;
}

/** How HiLight gave a word its level: when the reader turned the page, with the rest of a chapter, or from a backup. */
export type WordHow = 'read-past' | 'rest-of-chapter' | 'copy';

/** A word whose forms had different levels when they were joined under its dictionary form. */
export interface LevelMerge {
  /** The dictionary form. */
  word: string;
  /** The level it has now: the one the reader set last, else the one further along. */
  level: Level;
  /** The other level, which an undo gives the word: the other one set last, else the one furthest back. */
  earlier: Level;
  /** When `earlier` was set, when known: an undo puts that date back too. */
  earlierChanged?: number;
  /** The printed forms whose levels moved to it. */
  forms: string[];
  /** How the level kept was chosen: the reader set it last ('set'), or none was set and it is further along. */
  kept?: 'set' | 'further';
}

/** Sent to subscribers after levels changed in one language. */
export interface VocabChange {
  language: string;
  /** The stored rows that changed, with their new levels (0: no row any more). */
  entries: WordLevel[];
  /** From a set() call (or rows added from a backup): the same rows with the levels they had before it, each with its date when known (the reading diary keeps both). */
  before?: (WordLevel & { changed?: number })[];
  /** Other words whose shown level may have changed: printed forms that show a changed word's level. Read it with level(). */
  forms?: string[];
  /** Printed forms whose levels moved to their dictionary form. */
  moved?: { from: string; to: string }[];
  /**
   * The moves came from tidying the language's saved words as a whole (its words read, or its table of forms came into
   * use when a book of it opened), not from one word met while reading: the app says so once (R22 hana-1).
   */
  joined?: boolean;
  /** Words whose forms had different levels when they were joined: the app offers one undo. */
  merged?: LevelMerge[];
  /** Any word's shown level may have changed (a table of forms came or went): show every word again. */
  all?: boolean;
  /** Rows taken from a backup or word list (importRows), not set by the reader: the reading diary leaves them out. */
  imported?: boolean;
  /** Stored by another tab of the app (vocabulary.ts): shown here, but counted and noted where it was made. */
  elsewhere?: boolean;
}

// ─── Books ───────────────────────────────────────────────────────────

/** A place in a book: a spine section and optionally an element id in it. */
export interface BookLocation {
  sectionIndex: number;
  fragment: string | null;
}

export interface TocItem {
  label: string;
  /** Null when the entry points at a file that is not in the spine. */
  location: BookLocation | null;
  children: TocItem[];
}

/** One spine section, sanitised and ready to insert into the page. */
export interface Section {
  index: number;
  /** Inner HTML of the section's body: no scripts, no event handlers, images as blob URLs. */
  html: string;
  /** The section's own stylesheets, concatenated, without @import and url(). */
  css: string;
}

export interface Book {
  title: string;
  author: string;
  /** Primary language subtag from the metadata ("es" for "es-MX"), or null. */
  language: string | null;
  /** The publisher set the text top to bottom, lines running right to left (vertical-rl). Absent means false. */
  vertical?: boolean;
  toc: TocItem[];
  sectionCount: number;
  /**
   * Which part of its file the section is, when the file was too long to show at once and is shown in parts
   * (epub/long-files.ts): number counts from 1. Null for a section that is a whole file. Absent in books made by tests.
   */
  partOf?(index: number): { number: number; of: number } | null;
  section(index: number): Promise<Section>;
  /**
   * The section's text, one string per block of text (paragraph, heading,
   * list item, table cell ...), in document order, whitespace collapsed,
   * empty blocks dropped.
   */
  textBlocks(index: number): Promise<string[]>;
  /** Where a link found in a section leads, or null for an external or dead link. */
  resolve(href: string, fromSection: number): BookLocation | null;
  /** Release the blob URLs made for the book's images. */
  close(): void;
}

// ─── Dictionary ──────────────────────────────────────────────────────

export interface Definition {
  partOfSpeech: string;
  text: string;
  /**
   * Where or how the sense is used, as the dictionary labels it ("chiefly Mandarin", "with accusative", "colloquial"):
   * kept apart from `text`, which is only what the word means.
   */
  labels?: string[];
  /**
   * Set when the line carried a label, its words known (labels) or not: Wiktionary's definition endpoint keeps a
   * label's place but drops its words ("(archaic)", "(equestrianism)"). Absent in entries cached before it was kept.
   */
  qualified?: true;
  /** Set when the line names a grammatical form of another word ("plural of casa") instead of a meaning. */
  formOf?: true;
  /** With formOf: the word it is a form of ("casa"), when the line links to it. Absent in entries cached before it was kept. */
  lemma?: string;
  /**
   * Which of the dictionary's entries on the page the line is from (its part of speech under one etymology): lines
   * of one entry are about one word, so "plural of dan" is not about dans "in" (first-page check, 8 Dec 2026).
   * Absent in entries cached before it was kept.
   */
  group?: number;
  /** How the line's entry is read in Mandarin, tone-marked pinyin (地: "dì" for "earth", "de" for the adverb particle). */
  readings?: string[];
  /**
   * Set when the line says what the word does instead of giving words for it ("Particle indicating the preceding word
   * is used as an adverb"): a grammar word's use. Absent in entries cached before it was kept.
   */
  describes?: true;
  /** Set when the line is an editor's note on the word's use, not words for it ("Used primarily in Spain."): never chosen to fit a sentence. */
  note?: true;
  /**
   * Set on HiLight's own short definition of a common grammar word (dictionary/grammar-senses.ts), put before the
   * dictionary's senses when the word is looked up. Never stored.
   */
  ownSense?: true;
  /**
   * Set on a definition of the form printed in a card's sentence, put before the dictionary form's (sentence-help.ts):
   * that form, which the card then names ("apposta": on purpose, where the word is saved as apporre). Never stored.
   */
  printed?: string;
  /** Set on a definition in simple words (dictionary/simple-english.ts), put before the dictionary's. Never stored. */
  simple?: true;
  /** Set beside `simple` on a definition written for HiLight, not taken from Simple English Wiktionary. */
  written?: true;
  /**
   * In lemmaDefinitions, the dictionary form whose meaning this is, where the word is a form of more than one ("baja":
   * of the adjective bajo, "low", and of the verb bajar, "to go down"). Absent in entries stored before 10 Dec 2026.
   */
  of?: string;
  /**
   * Set beside `of` on the verb of a feminine participle (rotta: rotto: rompere, "to break"), which the panel lists last:
   * it is what the word means only where the sentence uses it as a verb ("si è rotta").
   */
  ofParticiplesVerb?: true;
  /**
   * Set on the line a sentence's fixed expression gives the word there ("ba meg om": be om, to ask for): the expression.
   * Only in entries fitted to a sentence, never stored.
   */
  expression?: string;
}

export interface DictionaryEntry {
  word: string;
  phonetic: string;
  definitions: Definition[];
  /** Set when the entry was found by searching Wiktionary for the word asked for, which has no entry of its own; `word` is then the dictionary form found. */
  via?: 'search';
  /** Set when the word is an inflected form: its dictionary form and that form's definitions. */
  lemma?: string;
  lemmaDefinitions?: Definition[];
  /**
   * The dictionary forms whose definitions lemmaDefinitions holds, each marked by Definition.of: the word's usual one
   * first, and another one its lines name ("baja": bajo and bajar). Absent before 10 Dec 2026, when only one was asked.
   */
  lemmasAsked?: string[];
  /**
   * The word a line of the entry points to without making this word its form ("alternative form of gern", "short for
   * 日曜日"), when the entry has meanings of its own: its definitions come as lemmaDefinitions, after the word's own.
   */
  seeAlso?: string;
  /**
   * Set when any of the entry came from the dictionary downloaded for offline use (offline-dictionary.ts), not from
   * Wiktionary: kept like any entry, for the word's meaning offline, and looked up again once Wiktionary may be
   * reachable (lookup.ts, current).
   */
  offline?: true;
}

export type LookupResult =
  | { ok: true; entry: DictionaryEntry }
  /**
   * `timeout`: the dictionary did not answer within the time limit; `offline`:
   * it could not be reached. `parts`, only with not-found: the entries of the
   * two words a compound is made of (krigsakademiet: krig, akademi).
   */
  | { ok: false; reason: 'offline' | 'timeout' | 'not-found'; parts?: DictionaryEntry[] };

/** Per-language dictionary choice; absent means Wiktionary. */
export interface DictionarySetting {
  customUrl: string;
}
