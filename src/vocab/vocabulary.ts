/**
 * The single owner of word levels. Saved words of each loaded language are
 * kept in memory so reads are synchronous; every change is written through
 * to the database and announced to subscribers. When the database cannot be
 * read or written, the words are kept in memory for the session and the
 * problem is reported (see storage.ts); levels change on the page all the same.
 * Changes that could not be written are written again with the next change
 * to their language. A language that could not be read is not written at all
 * (that could undo stored words): its read is tried again on the next load or
 * change, and once it works the stored words and the session's changes are
 * merged and writing resumes.
 *
 * Other tabs of the app on the same device share the database: each tab tells the others the words it stored (a
 * BroadcastChannel, `tabs`), and each reads those words' rows again and shows them, so that a word marked in one tab
 * shows its level in the other without a reload (edge paths, rare paths finding 7). The rows are read, not taken from
 * the message, so that the last write wins here as in the database; a word with a change of its own not stored yet
 * keeps it, as that write comes after.
 *
 * A level belongs to a word's dictionary form where one is known (see
 * WordForms): it is stored as the row of the dictionary form, and every
 * printed form with that dictionary form shows it. A printed form whose
 * dictionary form is not known keeps a row of its own, as before. When a
 * printed form that has a row of its own gets a known dictionary form, its
 * level moves to the dictionary form (consolidate). When the forms of one word
 * have different levels, the level the reader set last wins (else the one
 * further along in the reader's order), and the change says so (`merged`), so
 * that the app can offer one undo (Ane, 10 Dec: forms that HiLight finds to be
 * one word join at once). Rows just brought in from a backup or another device
 * are the exception: there each form keeps and shows its own level (`apart`)
 * until the reader is asked, at a chapter's end, and matches them
 * (`matchForms`, R21 design A), or leaves them as they are (`left`), which
 * keeps them apart from then on.
 */
import { DEFAULT_LEVELS, levelRank } from '../levels/config';
import { isStoredLevel, type Level, type LevelMerge, type VocabChange, type VocabRow, type WordHow, type WordLevel } from '../types';
import { onRetrySaving, saveFailed, readStored, reportStorageProblem, storedLength, storedOnce, writeStored } from '../storage';
import { DatabaseBlockedError, deleteWords, getWordRows, getWords, putWords, writeWords } from './db';
import { formsLeft } from './forms-left';
import { levelForms } from './level-forms';
import { withWordKeys } from './same-word';
import { putBack } from './put-back';
import { createSavedUnder, keptSpelling } from './saved-under';
import type { SavedLevels } from '../phrases/forms';
import { createWordHows, howOfRow, type WordHows } from './word-hows';
import { onChangeKept } from './changes';
import { markedByVersion } from './marked-by';
import { slicePauses } from '../reader/slices';
import { scriptsSharingLevels } from './both-scripts';

export { putBack };

/** A level with the date it was last set, where that is known (see Vocabulary.set's `dated`). */
export type DatedWordLevel = WordLevel & { changed?: number };

/**
 * What the vocabulary needs to know about dictionary forms: the store of forms
 * known on this device (src/phrases/forms.ts), with the words that keep a
 * level of their own already left out (see src/vocab/level-forms.ts).
 */
export interface WordForms {
  /** The dictionary form whose level the word shows; the word itself when none is known. */
  formOf(language: string, word: string): string;
  /** The words whose dictionary form this is (not the form itself). */
  formsOf(language: string, form: string): string[];
  /** Read the language's known forms. Never rejects. */
  load(language: string): Promise<void>;
  /** The word was given a level: make its dictionary form survive a reload, and go with the words to another device. */
  keep(language: string, word: string): void;
  /** Hear of words whose dictionary form became known or changed; `all` when any word's may have (a table of forms came or went). */
  subscribe(listener: (language: string, words: string[], all?: boolean) => void): () => void;
  /** Words that may show this dictionary form's level whichever word they follow now (repainted when it changes); formsOf when absent. */
  relatedForms?(language: string, form: string): string[];
  /**
   * The word a level given to this word is saved under, when `isSaved` tells the words saved so far; formOf when absent.
   * Once it is saved there, formOf gives that word too.
   */
  markedAs?(language: string, word: string, isSaved: (word: string) => boolean): string;
  /** From now on the word is its own dictionary form: the reader took its level away, and no other word's level may show in its place. */
  keepItself?(language: string, word: string): void;
  /** Tell the forms which words are saved, and whose level each word shows. */
  useSaved?(saved: SavedLevels): void;
  /**
   * Whether the language's dictionary forms are final (its table of forms is in use, or none will come); always,
   * when absent. Until then no level moves: a guess can be overruled by the table, and a moved level is not moved back.
   */
  settled?(language: string): boolean;
}

export interface Vocabulary {
  /** Read a language's saved words into memory. Idempotent; concurrent calls share one read. Must resolve before level() or saved() is used for that language. */
  load(language: string): Promise<void>;
  /**
   * The word's level: its dictionary form's when that is known, unless its forms have different levels (`apart`),
   * when a form with a level of its own shows that; 0 when it is not saved (or the language is not loaded).
   */
  level(language: string, word: string): Level;
  /** The word whose level the given word shows and sets: its dictionary form when known, else the word itself. */
  levelWord(language: string, word: string): string;
  /** The saved words (every level but 0) of a loaded language. */
  saved(language: string): WordLevel[];
  /** The same words one at a time, for a question that is answered after a few of them. */
  eachSaved(language: string): Iterable<WordLevel>;
  /** When a saved word's level was last set (ms since 1970), or undefined when that is not known (saved before dates were kept, or not saved). */
  changedAt(language: string, word: string): number | undefined;
  /**
   * Set levels (0 forgets the word). A word whose dictionary form is known sets
   * the level of that form, and its forms lose any level of their own; with
   * `exact` each entry is stored as given (an undo). With `dated` too, each
   * entry's `changed` is kept as its date (none when absent) instead of now, so
   * that a change and its undo leave the reader's dates as they were (see
   * putBack). Entries that do not change anything are skipped. Returns the
   * previous levels of the rows that changed, each with its date when known;
   * undoSet() turns them into an undo. Notifies subscribers once if anything
   * changed, before the change is stored, so the page shows it at once. Loads
   * the language first if needed. A change that cannot be
   * stored is kept in memory and reported, not thrown.
   */
  set(language: string, entries: DatedWordLevel[], options?: { exact?: boolean; dated?: boolean }): Promise<DatedWordLevel[]>;
  /**
   * Words whose forms have different levels, kept apart until the reader matches them (R21 design A): each dictionary
   * form, with its printed forms that keep a level of their own. A level set on any of them gives them all that level.
   */
  apart(language: string): { word: string; forms: string[] }[];
  /** Give each of these dictionary forms and its forms one level: the one the reader set last, else the one further along. Announced with `merged`. */
  matchForms(language: string, words: string[]): Promise<void>;
  /** Store rows from an export file, each word under its key (src/vocab/same-word.ts). Throws if the value is not an array; skips rows that are not a valid VocabRow. Returns the number stored (in memory only, when the database refuses them). Notifies once per language. `how`: what the rows that change a level here are marked with (word-hows.ts); the file's own mark when absent. */
  importRows(rows: unknown, how?: WordHow): Promise<number>;
  /** The rows of a loaded language, as an export file holds them. */
  exportRows(language: string): VocabRow[];
  /**
   * Whether the language's words are in memory (read, or changed in this visit, which reads them first). A language
   * that is not holds nothing beyond its stored rows, so a backup can take those without reading the words in.
   */
  inMemory(language: string): boolean;
  /** Whether the language's stored words could not be read: what is in memory is then only this visit's changes. */
  couldNotRead(language: string): boolean;
  // The three below are optional for stand-ins of the vocabulary in tests; the vocabulary itself has them.
  /** How the word got its level, where that is kept with it (src/vocab/word-hows.ts); undefined otherwise. */
  how?(language: string, word: string): WordHow | undefined;
  /** The words of a language whose `how` is kept. */
  hows?(language: string): ReadonlyMap<string, WordHow>;
  /** HiLight marked these words (row keys) in one of its own ways: kept with each word that still has a level. */
  markHow?(language: string, words: readonly string[], how: WordHow): Promise<void>;
  subscribe(listener: (change: VocabChange) => void): () => void;
}

function isVocabRow(value: unknown): value is VocabRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.language === 'string' && typeof row.word === 'string' && isStoredLevel(row.level);
}

/** A row's date of its last change, when it holds a sound one. */
function changedOf(row: { changed?: unknown }): number | undefined {
  const at = row.changed;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : undefined;
}

export interface VocabularyOptions {
  /** The dictionary forms known; without them every word keeps its own level. */
  forms?: WordForms;
  /** A level's place in the reader's order (higher: further along). */
  rank?: (level: Level) => number;
  /** The name of the BroadcastChannel on which the app's tabs tell each other the rows they stored; none when absent. */
  tabs?: string;
  /** Dictionary forms whose forms the reader chose to leave at their own levels: never joined on their own. */
  left?: (language: string) => ReadonlySet<string>;
}

/** What a tab tells the others after storing rows or deleting them: the words. */
interface StoredElsewhere {
  language: string;
  words: string[];
}

function isStoredElsewhere(data: unknown): data is StoredElsewhere {
  if (typeof data !== 'object' || data === null) return false;
  const told = data as Record<string, unknown>;
  return typeof told.language === 'string' && Array.isArray(told.words) && told.words.every((word) => typeof word === 'string');
}

/** From this many saved words in a language, the dictionary forms of all of them are worked out in slices (formsChangedAll). */
const WORK_OUT_IN_SLICES_FROM = 300;

/** localStorage key prefix (one per language) of the rows kept before levels moved to dictionary forms. */
export const BEFORE_FORMS_KEY = 'hilight-words-before-forms';

/**
 * The most localStorage may hold (characters) with a safety copy written. It holds about 5 MB for the whole site,
 * settings and place in the book included: a copy of 200,000 words took 2.9 MB, so a second language that size left no
 * room for them, and every setting written after it failed with "This device is full" (20 Dec 2026). A copy that
 * would pass this is not kept; the words stay in the database as they are.
 */
export const MOST_STORED_WITH_BEFORE_FORMS = 2_000_000;

/**
 * The longest safety copy kept (characters, about 4,000 words): nothing in localStorage may grow with the number of
 * saved words (e2e/long-book-memory.e2e.mjs). A larger Vocabulary keeps its safety in the backups made before each
 * update (src/app/update-copy.ts), which are kept in the database.
 */
export const LONGEST_BEFORE_FORMS_COPY = 60_000;

/**
 * The language's rows as they were the first time this version read them,
 * before any level moved from a printed form to its dictionary form: kept
 * once, in localStorage, so that the earlier state can be brought back by
 * hand if the move turns out wrong for someone's data (src/app/give-back-levels.ts reads it). Only a short one.
 */
function keepBeforeForms(forms: WordForms | undefined, language: string, rows: VocabRow[]): void {
  if (!forms || rows.length === 0) return;
  const key = `${BEFORE_FORMS_KEY}:${language}`;
  if (readStored(key) !== null) return;
  const copy = JSON.stringify({ kept: new Date().toISOString(), words: rows.map((row) => [row.word, row.level]) });
  if (copy.length > LONGEST_BEFORE_FORMS_COPY) return;
  if (storedLength() + key.length + copy.length <= MOST_STORED_WITH_BEFORE_FORMS) writeStored(key, copy);
}

/** The levels words had before a change, each with its date, so that putting it back (an undo, undoSet) puts the date back too. */
function levelsBefore(changed: readonly (readonly [string, { before: Level }])[], dates: ReadonlyMap<string, number>): DatedWordLevel[] {
  return changed.map(([word, { before }]) => {
    const at = dates.get(word);
    return before !== 0 && at !== undefined ? { word, level: before, changed: at } : { word, level: before };
  });
}

/** Date each changed level: with the date given for it, where one is (undefined: no date), else now. A word with no level has none. */
function setDates(dates: Map<string, number>, changed: readonly WordLevel[], given: ReadonlyMap<string, number | undefined>): void {
  const now = Date.now();
  for (const { word, level } of changed) {
    const at = given.has(word) ? given.get(word) : now;
    if (level === 0 || at === undefined) dates.delete(word);
    else dates.set(word, at);
  }
}

/**
 * What an undo gives back after the levels of one word's forms met at `kept`: the other level set last, else (none has a
 * date) the least far along, else any other. At least one of the rows has another level than `kept`.
 */
function levelToGiveBack(rows: readonly { level: Level; at: number }[], kept: Level, rank: (level: Level) => number): { earlier: Level; earlierAt: number } {
  const others = rows.filter(({ level }) => level !== kept);
  const last = others.reduce((latest, row) => (row.at > latest.at ? row : latest));
  if (last.at > 0) return { earlier: last.level, earlierAt: last.at };
  const least = rows.reduce((lowest, row) => (rank(row.level) < rank(lowest.level) ? row : lowest));
  return { earlier: rank(least.level) !== rank(kept) ? least.level : others[0]!.level, earlierAt: 0 };
}

/** An export file's rows by language: each valid row with its level, date and `how`, the rest left out. */
function validRowsByLanguage(rows: readonly unknown[]): Map<string, VocabRow[]> {
  const byLanguage = new Map<string, VocabRow[]>();
  for (const row of rows) {
    if (!isVocabRow(row)) continue;
    const changed = changedOf(row);
    const how = howOfRow(row);
    const clean: VocabRow = { language: row.language, word: row.word, level: row.level, ...(changed !== undefined && { changed }), ...(how !== undefined && { how }) };
    const group = byLanguage.get(row.language);
    if (group) group.push(clean);
    else byLanguage.set(row.language, [clean]);
  }
  return byLanguage;
}

/** A language's words as rows, one at a time. */
function* rowsOf(words: ReadonlyMap<string, Level> | undefined): Generator<WordLevel> {
  for (const [word, level] of words ?? []) yield { word, level };
}

export function createVocabulary({ forms, rank = (level) => levelRank(DEFAULT_LEVELS, level), tabs, left = () => new Set() }: VocabularyOptions = {}): Vocabulary {
  const loaded = new Map<string, Map<string, Level>>();
  /** Goes up whenever a word is saved or forgotten, or a language's words are read: the forms keep answers until it does. */
  let savedChanged = 0;
  /** Which word a level is saved under, and the levels given before that is known. */
  const under = createSavedUnder(forms);
  const { keyOf } = under;
  /** Per language, when each saved word's level was last set, where that is known (story VT3). */
  const dates = new Map<string, Map<string, number>>();
  const datesOf = (language: string): Map<string, number> => {
    let found = dates.get(language);
    if (!found) dates.set(language, (found = new Map()));
    return found;
  };
  /** Per language, how each word got its level, where that is kept (B-011). */
  const hows = createWordHows();
  /** Reads in flight, by language. */
  const reading = new Map<string, Promise<Map<string, Level>>>();
  /** Languages whose saved words could not be read: their map holds only this session's changes. */
  const unread = new Set<string>();
  /** Per language, changes not stored yet (0 deletes the word). */
  const unsaved = new Map<string, Map<string, Level>>();
  const listeners = new Set<(change: VocabChange) => void>();
  /** Per language, the printed forms kept apart from their dictionary form, each with that form (see `apart`). */
  const held = new Map<string, Map<string, string>>();
  const heldOf = (language: string): Map<string, string> => {
    let found = held.get(language);
    if (!found) held.set(language, (found = new Map()));
    return found;
  };
  /** The level a word shows: its own while it is kept apart from its dictionary form, else its dictionary form's. */
  const shownLevel = (language: string, words: Map<string, Level>, word: string): Level => {
    if (under.waits(language, word)) return words.get(word) ?? 0;
    const own = held.get(language)?.has(word) || under.isGuess(language) ? words.get(word) : undefined;
    // A form with a row of its own whose dictionary form has none (not joined yet: the table of forms is still on its
    // way, or its forms are kept apart) shows its own level, never Unknown (R22 hana-5: a Learning word drawn Unknown).
    return own ?? words.get(keyOf(language, word)) ?? words.get(word) ?? scripts.level(language, words, keyOf(language, word)) ?? 0;
  };

  const scripts = scriptsSharingLevels(rank, (language) => loaded.get(language), (language, word) => keyOf(language, word)); // Chinese 書 and 书
  function notify(given: VocabChange): void {
    const change = scripts.told(given);
    for (const listener of [...listeners]) listener(change);
  }

  const otherTabs = tabs && typeof BroadcastChannel === 'function' ? new BroadcastChannel(tabs) : null;
  otherTabs?.addEventListener('message', (event) => {
    if (isStoredElsewhere(event.data)) void takeStoredElsewhere(event.data);
  });

  /** Tell the other tabs the words just stored. */
  function tellOtherTabs(language: string, words: string[]): void {
    if (words.length > 0) otherTabs?.postMessage({ language, words } satisfies StoredElsewhere);
  }

  /**
   * Words another tab stored: their rows read again into a loaded language and shown (a language not loaded reads
   * them when it is). A word changed here and not stored yet keeps this tab's level.
   */
  async function takeStoredElsewhere({ language, words: told }: StoredElsewhere): Promise<void> {
    if (!loaded.has(language) || unread.has(language)) return;
    let rows: VocabRow[];
    try {
      rows = await getWordRows(language, told);
    } catch {
      return; // Shown at the next load, as before.
    }
    const words = loaded.get(language);
    if (!words || unread.has(language)) return;
    const stored = new Map(rows.map((row) => [row.word, row]));
    const waiting = unsaved.get(language);
    const known = datesOf(language);
    const entries: WordLevel[] = [];
    for (const word of told) {
      if (waiting?.has(word)) continue;
      const row = stored.get(word);
      const changed = row && changedOf(row);
      if (changed === undefined) known.delete(word);
      else known.set(word, changed);
      hows.take(language, word, row);
      const level = row?.level ?? 0;
      if ((words.get(word) ?? 0) !== level) entries.push({ word, level });
    }
    if (entries.length === 0) return;
    apply(words, entries);
    const changedWords = new Set(entries.map((e) => e.word));
    const shown = formsShowing(language, changedWords, changedWords);
    notify({ language, entries, elsewhere: true, ...(shown.length > 0 && { forms: shown }) });
  }

  // A saved word is a dictionary form of its own (see src/phrases/forms.ts, rule (b)).
  const isSaved = (language: string, word: string) => loaded.get(language)?.has(word) === true;
  forms?.useSaved?.({
    isSaved,
    showsLevelOf: (language, word) => {
      const key = keyOf(language, word);
      return key !== word && isSaved(language, key) ? key : undefined;
    },
    version: () => savedChanged,
  });

  /** The language's words in memory, read first when they are not (or could not be). */
  function wordsOf(language: string): Promise<Map<string, Level>> {
    const words = loaded.get(language);
    if (words && !unread.has(language)) return Promise.resolve(words);
    let pending = reading.get(language);
    if (!pending) {
      pending = read(language).finally(() => reading.delete(language));
      reading.set(language, pending);
    }
    return pending;
  }

  async function read(language: string): Promise<Map<string, Level>> {
    const before = loaded.get(language);
    let rows: VocabRow[];
    try {
      [rows] = await Promise.all([getWords(language), forms?.load(language)]);
    } catch (error) {
      if (!unread.has(language)) console.error('[hilight] could not read saved words:', error);
      unread.add(language);
      reportStorageProblem(error instanceof DatabaseBlockedError ? 'blocked' : 'unavailable');
      const words = before ?? new Map<string, Level>();
      loaded.set(language, words);
      savedChanged++;
      return words;
    }
    keepBeforeForms(forms, language, rows);
    hows.read(language, rows, unsaved.get(language));
    // The stored words, with this session's changes that are not stored yet on top.
    const words = new Map(rows.map((row) => [row.word, row.level]));
    const known = datesOf(language);
    for (const row of rows) {
      const at = changedOf(row);
      if (at !== undefined && !known.has(row.word)) known.set(row.word, at);
    }
    apply(words, Array.from(unsaved.get(language) ?? [], ([word, level]) => ({ word, level })));
    loaded.set(language, words);
    savedChanged++;
    const wasUnread = unread.delete(language);
    // Rows of printed forms whose dictionary form is known now (words saved before levels followed it, or rows of an imported file).
    const tidied = consolidate(language, words, [...words.keys()]);
    if (wasUnread) {
      const shown = before ?? new Map<string, Level>();
      const appeared = [...words].filter(([word, level]) => shown.get(word) !== level).map(([word, level]) => ({ word, level }));
      await flush(language);
      if (appeared.length > 0 || tidied) notify({ language, entries: appeared, ...(tidied && { forms: tidied.forms, moved: tidied.moved, merged: tidied.merged, joined: true }) });
    } else if (tidied) {
      await flush(language);
      notify({ language, ...tidied, joined: true });
    }
    return words;
  }

  function load(language: string): Promise<void> {
    return wordsOf(language).then(() => undefined);
  }

  /** Note entries to be stored with the language's next write. */
  function remember(language: string, entries: WordLevel[]): void {
    let changes = unsaved.get(language);
    if (!changes) unsaved.set(language, (changes = new Map()));
    for (const { word, level } of entries) changes.set(word, level);
  }

  /** Write the language's unstored changes: levels other than 0 are stored, 0 is deleted. Nothing is written to a language that could not be read. A failure is reported, not thrown; the changes are kept for the next write. */
  async function flush(language: string): Promise<void> {
    const changes = unsaved.get(language);
    if (!changes || changes.size === 0 || unread.has(language)) return;
    const batch = [...changes];
    const rows: VocabRow[] = [];
    const forgotten: string[] = [];
    for (const [word, level] of batch) {
      if (level === 0) forgotten.push(word);
      else {
        const changed = dates.get(language)?.get(word);
        rows.push(hows.row(changed === undefined ? { language, word, level } : { language, word, level, changed }));
      }
    }
    try {
      // A put and a delete together (a level moved to a dictionary form) are one transaction.
      if (rows.length > 0 && forgotten.length > 0) await writeWords(language, rows, forgotten);
      else await Promise.all([putWords(rows), deleteWords(language, forgotten)]);
    } catch (error) {
      console.error('[hilight] could not save words:', error);
      saveFailed('words', error);
      return;
    }
    // A word changed again during the write is left for the next one.
    for (const [word, level] of batch) if (changes.get(word) === level) changes.delete(word);
    tellOtherTabs(language, batch.map(([word]) => word));
    storedOnce();
  }

  function apply(words: Map<string, Level>, entries: WordLevel[]): void {
    for (const { word, level } of entries) {
      if (words.has(word) === (level === 0)) savedChanged++;
      if (level === 0) words.delete(word);
      else words.set(word, level);
    }
  }

  /** The printed forms that show the level of the given words, apart from the words themselves. */
  function formsShowing(language: string, words: Iterable<string>, except: ReadonlySet<string>): string[] {
    if (!forms) return [];
    const result = new Set<string>();
    for (const word of words) for (const form of forms.relatedForms?.(language, word) ?? forms.formsOf(language, word)) if (!except.has(form)) result.add(form);
    return [...result];
  }

  /**
   * Move the levels of the given words that are printed forms with a known
   * dictionary form, and a row of their own, to that dictionary form, in
   * memory, noted for the next write. Where the dictionary form and its forms
   * have different levels, the one the reader set last wins (one with a
   * date); where none has a date, the one further along. With a set to
   * `match` (an import, or the chapter end's question), only those dictionary
   * forms join; the others' forms are kept apart.
   * Returns the change to announce, or null when nothing moved.
   */
  function consolidate(language: string, words: Map<string, Level>, candidates: Iterable<string>, match: ReadonlySet<string> | 'all' = 'all'): Required<Omit<VocabChange, 'language' | 'all' | 'before' | 'elsewhere' | 'imported' | 'joined'>> | null {
    if (!forms || under.isGuess(language)) return null;
    const apart = heldOf(language);
    const leftAlone = match === 'all' ? left(language) : new Set<string>();
    const groups = new Map<string, string[]>();
    for (const word of candidates) {
      if (!words.has(word)) {
        apart.delete(word);
        continue;
      }
      const key = keyOf(language, word);
      if (key === word) {
        apart.delete(word);
        continue;
      }
      const group = groups.get(key);
      if (group) group.push(word);
      else groups.set(key, [word]);
    }
    if (groups.size === 0) return null;
    const entries: WordLevel[] = [];
    const moved: { from: string; to: string }[] = [];
    const merged: LevelMerge[] = [];
    for (const [key, members] of groups) {
      const own = words.get(key);
      const known = datesOf(language);
      const levels = [...(own === undefined ? [] : [own]), ...members.map((word) => words.get(word)!)];
      // Forms at different levels that HiLight found to be one word (a table, a lookup or a rule of forms that came
      // later) are joined at once, to the level set last (Ane, 10 Dec). Rows brought in from a backup or another device
      // wait for the reader (R21 design A): the chapter's end asks about them. Forms the reader left as they are stay so.
      if (levels.some((level) => level !== levels[0]) && (match === 'all' ? leftAlone.has(key) : !match.has(key))) {
        for (const word of members) apart.set(word, key);
        continue;
      }
      for (const word of members) apart.delete(word);
      // Each one's date as it was before the join (the join changes them below).
      const dateBefore = new Map([key, ...members].map((word) => [word, known.get(word)] as const));
      let winner = levels[0]!;
      for (const level of levels) if (rank(level) > rank(winner)) winner = level;
      // A level the reader set (it has a date) is never overruled by one nobody set: the newest set one wins (story
      // KW2; "further along" undid marks the reader had just lowered, R20 L2). Only where none was set does the level
      // further along win.
      let newestSet = -1;
      for (const word of own === undefined ? members : [key, ...members]) {
        const at = known.get(word);
        if (at !== undefined && at > newestSet) {
          newestSet = at;
          winner = words.get(word)!;
        }
      }
      if (own !== winner) {
        entries.push({ word: key, level: winner });
        hows.forget(language, key);
      }
      const newest = Math.max(...[key, ...members].map((word) => known.get(word) ?? 0));
      if (newest > 0) known.set(key, newest);
      for (const word of members) {
        known.delete(word);
        hows.forget(language, word);
        entries.push({ word, level: 0 });
        moved.push({ from: word, to: key });
      }
      if (levels.some((level) => level !== winner)) {
        const rows = (own === undefined ? members : [key, ...members]).map((word) => ({ level: words.get(word)!, at: dateBefore.get(word) ?? 0 }));
        const { earlier, earlierAt } = levelToGiveBack(rows, winner, rank);
        merged.push({ word: key, level: winner, earlier, ...(earlierAt > 0 && { earlierChanged: earlierAt }), forms: members, kept: newestSet >= 0 ? 'set' : 'further' });
      }
    }
    if (entries.length === 0) return null;
    apply(words, entries);
    remember(language, entries);
    for (const { from } of moved) forms.keep(language, from);
    return { entries, forms: formsShowing(language, groups.keys(), new Set(entries.map((e) => e.word))), moved, merged };
  }

  /**
   * Any word's dictionary form may have changed (a table of forms came or
   * went): every saved printed form whose dictionary form is known now moves
   * to it, in one write (one transaction), and every word on the page is
   * shown again. After a read in flight, which may have missed the change.
   */
  function formsChangedAll(language: string): void {
    const run = () => {
      const words = loaded.get(language);
      if (!words || unread.has(language)) return;
      under.settle(language, { words, dates: datesOf(language), held: heldOf(language) }, (entries) => {
        for (const { word } of entries) hows.forget(language, word);
        apply(words, entries);
        remember(language, entries);
      });
      const tidied = consolidate(language, words, [...words.keys()]);
      void flush(language);
      notify({ language, entries: tidied?.entries ?? [], all: true, ...(tidied && { moved: tidied.moved, merged: tidied.merged, joined: true }) });
    };
    const pending = reading.get(language);
    if (pending) void pending.then(() => runAfterWorkingOut(language, run), () => {});
    else runAfterWorkingOut(language, run);
  }

  /**
   * A large vocabulary's dictionary forms are worked out a few milliseconds at a time before `run` joins them, so that
   * the join itself only reads answers already known (the forms keep them, see phrases/forms.ts). Asked all at once,
   * 4,000 saved words held a phone for half a second each time the app opened, as the table of forms arrived (12 Dec).
   */
  function runAfterWorkingOut(language: string, run: () => void): void {
    const words = loaded.get(language);
    if (!forms || !words || words.size < WORK_OUT_IN_SLICES_FROM) {
      run();
      return;
    }
    void (async () => {
      const pause = slicePauses();
      for (const word of [...words.keys()]) {
        keyOf(language, word);
        await pause();
      }
      run();
    })();
  }

  /** Dictionary forms became known: levels of those printed forms move, and the forms on the page take their word's level. */
  forms?.subscribe((language, learned, all) => {
    if (all) {
      formsChangedAll(language);
      return;
    }
    const words = loaded.get(language);
    if (!words || unread.has(language) || reading.has(language)) return;
    // What each word showed before: its own row, as it had none followed before (a changed form is rare and not told apart).
    const before = new Map(learned.map((word) => [word, words.get(word) ?? 0]));
    const tidied = consolidate(language, words, learned);
    const changedWords = new Set(tidied?.entries.map((e) => e.word));
    const shown = learned.filter((word) => !changedWords.has(word) && shownLevel(language, words, word) !== before.get(word));
    if (!tidied && shown.length === 0) return;
    if (tidied) void flush(language);
    notify({
      language,
      entries: tidied?.entries ?? [],
      forms: [...new Set([...(tidied?.forms ?? []), ...shown])],
      ...(tidied && { moved: tidied.moved, merged: tidied.merged }),
    });
  });

  // Changes that waited for room are tried again (src/storage.ts), not only with the next change to their language.
  onRetrySaving(async () => {
    for (const language of unsaved.keys()) await flush(language);
    return [...unsaved].every(([language, waiting]) => waiting.size === 0 || unread.has(language));
  });

  return {
    load,

    level(language, word) {
      const words = loaded.get(language);
      return words ? shownLevel(language, words, keptSpelling(words, language, word)) : 0;
    },

    levelWord: (language, word) => scripts.levelKey(language, keptSpelling(loaded.get(language), language, word)),

    saved: (language) => [...rowsOf(loaded.get(language))],
    eachSaved: (language) => rowsOf(loaded.get(language)),

    changedAt(language, word) {
      return loaded.get(language)?.has(word) ? dates.get(language)?.get(word) : undefined;
    },

    async set(language, given, { exact = false, dated = false } = {}) {
      const words = await wordsOf(language);
      const entries = exact ? given : given.map((entry) => ({ ...entry, word: keptSpelling(words, language, entry.word) }));
      const known = datesOf(language);
      const givenDates = new Map<string, number | undefined>();

      // A word given twice ends at its last level; its "before" is the level it had on entry.
      const changes = new Map<string, { before: Level; after: Level }>();
      const touch = (word: string, level: Level) => {
        const change = changes.get(word) ?? { before: words.get(word) ?? 0, after: level };
        change.after = level;
        changes.set(word, change);
      };
      const shownBefore = new Map(entries.map(({ word }) => [word, shownLevel(language, words, word)] as const));
      const savedNow = (word: string) => (changes.get(word)?.after ?? words.get(word) ?? 0) !== 0;
      for (const { word, level, changed } of entries) {
        if (exact) under.drop(language, word);
        else under.note(language, word, level);
        const key = exact ? word : scripts.rowFor(language, under.savedAs(language, word, savedNow), entries);
        if (dated) givenDates.set(key, changed);
        touch(key, level);
        if (exact) continue;
        // One level per word: its forms keep none of their own, and the form that led here is known after a reload.
        for (const form of under.formsLosingTheirs(language, { words, dates: known, held: heldOf(language) }, key)) touch(form, 0);
      }
      const redated = (word: string, after: Level) => dated && after !== 0 && givenDates.has(word) && givenDates.get(word) !== known.get(word);
      const changed = [...changes].filter(([word, { before, after }]) => before !== after || redated(word, after));
      if (changed.length === 0) {
        if (!exact) under.keepForms(language, entries);
        // A level taken off a word that only showed its guessed dictionary form's: no row changes, but the page does.
        const hidden = entries.map(({ word }) => word).filter((word) => shownLevel(language, words, word) !== shownBefore.get(word));
        if (hidden.length > 0) notify({ language, entries: [], forms: hidden });
        return [];
      }

      const next = changed.map(([word, { after }]) => ({ word, level: after }));
      const previous = levelsBefore(changed, known);
      setDates(known, next, givenDates);
      hows.set(language, changed);
      apply(words, next);
      remember(language, next);
      if (!exact) under.keepForms(language, entries);
      // A form whose level went to its dictionary form is no longer apart from it.
      const apart = held.get(language);
      if (apart) for (const { word, level } of next) if (level === 0) apart.delete(word);
      // A word whose level was taken away shows none: not that of another word its spelling may be a form of.
      if (!exact) for (const { word, level } of entries) if (level === 0 && shownLevel(language, words, word) !== 0) forms?.keepItself?.(language, word);
      // Told before it is stored: the page shows a level the moment it is set (a mark is drawn on the word as the reader
      // presses), not after the database's write, which takes 20 to 150 ms on a phone and landed in the middle of the
      // mark's motion (thread "Smooth the word-marking animation", 10 Dec). A write that fails is reported (saveFailed)
      // and its changes are kept for the next one, so the level shown stays the one this session holds.
      const shown = formsShowing(language, changes.keys(), new Set(changes.keys()));
      notify(shown.length > 0 ? { language, entries: next, before: previous, forms: shown } : { language, entries: next, before: previous });
      await flush(language);
      return previous;
    },

    apart(language) {
      const words = loaded.get(language);
      const groups = new Map<string, string[]>();
      for (const [form, key] of held.get(language) ?? []) {
        if (!words?.has(form) || keyOf(language, form) !== key) continue;
        const group = groups.get(key);
        if (group) group.push(form);
        else groups.set(key, [form]);
      }
      return Array.from(groups, ([word, forms]) => ({ word, forms }));
    },

    async matchForms(language, keys) {
      const words = await wordsOf(language);
      const wanted = new Set(keys);
      const members = [...(held.get(language) ?? [])].filter(([, key]) => wanted.has(key)).map(([form]) => form);
      const tidied = consolidate(language, words, members, wanted);
      if (!tidied) return;
      await flush(language);
      notify({ language, ...tidied });
    },

    async importRows(rows, how) {
      if (!Array.isArray(rows)) throw new Error('Expected an array of rows');
      let stored = 0;
      for (const [language, rowsAsGiven] of validRowsByLanguage(rows)) {
        // An older file, or a device that saved both, may have "don’t" and "don't", or Arabic كَتَبَ and كتب: one word, under its key.
        const languageRows: VocabRow[] = withWordKeys(rowsAsGiven, language, rank).map((row) => ({ language, ...row }));
        const entries = languageRows.map(({ word, level }) => ({ word, level }));
        const known = datesOf(language);
        // A read in flight would otherwise miss the rows written below.
        await reading.get(language);
        hows.imported(language, languageRows, rowsAsGiven, unread.has(language) ? undefined : loaded.get(language), how);
        // What the rows had here before, with their dates, when the language is in memory (the count of words changed since the last backup reads it).
        const here = loaded.get(language);
        const before: DatedWordLevel[] | undefined = here
          ? languageRows.map(({ word }) => {
              const level = here.get(word) ?? 0;
              const at = known.get(word);
              return level !== 0 && at !== undefined ? { word, level, changed: at } : { word, level };
            })
          : undefined;
        for (const row of languageRows) if (row.changed !== undefined) known.set(row.word, row.changed);
        if (loaded.has(language)) {
          apply(await wordsOf(language), entries);
          remember(language, entries);
          await flush(language);
        } else {
          try {
            await putWords(languageRows);
            tellOtherTabs(language, languageRows.map((row) => row.word));
          } catch (error) {
            console.error('[hilight] could not save imported words:', error);
            saveFailed('words', error);
            // Held in memory on top of the language's stored words, and written with its next change.
            apply(await wordsOf(language), entries);
            remember(language, entries);
          }
        }
        stored += rowsAsGiven.length;
        notify(before ? { language, entries, before, imported: true } : { language, entries, imported: true });
        // Imported rows of printed forms whose dictionary form is known move to it, as at loading.
        const words = loaded.get(language);
        const tidied = words && !unread.has(language) ? consolidate(language, words, entries.map((e) => e.word), new Set()) : null;
        if (tidied) {
          await flush(language);
          notify({ language, ...tidied });
        }
      }
      return stored;
    },

    exportRows: (language) => exportedRows(language, loaded.get(language), dates.get(language), hows),
    inMemory: (language) => loaded.has(language),

    couldNotRead: (language) => unread.has(language),

    how: hows.get,
    hows: hows.all,

    async markHow(language, words, how) {
      const here = loaded.get(language);
      const marked = here ? hows.mark(language, words, here, how) : [];
      if (marked.length === 0) return;
      remember(language, marked);
      await flush(language);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The rows of a loaded language, as an export file holds them: each with its date and `how` where they are kept. */
function exportedRows(language: string, words: ReadonlyMap<string, Level> | undefined, dates: ReadonlyMap<string, number> | undefined, hows: WordHows): VocabRow[] {
  const rows: VocabRow[] = [];
  for (const [word, level] of words ?? []) {
    if (level === 0) continue;
    const changed = dates?.get(word);
    rows.push(hows.row(changed === undefined ? { language, word, level } : { language, word, level, changed }));
  }
  return rows;
}

/** Per vocabulary: how many changes it announced, and the number of the last change to each word ("language\nword"). */
const changeLogs = new WeakMap<Pick<Vocabulary, 'subscribe'>, { count: number; words: Map<string, number> }>();

function changeLog(vocab: Pick<Vocabulary, 'subscribe'>): { count: number; words: Map<string, number> } {
  let log = changeLogs.get(vocab);
  if (!log) {
    const created = { count: 0, words: new Map<string, number>() };
    vocab.subscribe(({ language, entries }) => {
      created.count++;
      for (const { word } of entries) created.words.set(`${language}\n${word}`, created.count);
    });
    changeLogs.set(vocab, created);
    log = created;
  }
  return log;
}

/**
 * The undo of a set() call that has just returned `previous`: each word goes
 * back to its earlier level and date (putBack) unless it has been changed
 * since, so a word the reader set again (even to the same level) keeps that.
 */
export function undoSet(vocab: Pick<Vocabulary, 'set' | 'subscribe'>, language: string, previous: DatedWordLevel[]): (only?: readonly string[]) => Promise<DatedWordLevel[]> {
  const log = changeLog(vocab);
  const since = log.count;
  // `only`: these words alone, as the list of words changed undoes one row (R21 design A).
  return (only?: readonly string[]) =>
    putBack(
      vocab,
      language,
      previous.filter(({ word }) => (only === undefined || only.includes(word)) && (log.words.get(`${language}\n${word}`) ?? 0) <= since),
    );
}

/** The reader's order of levels, for deciding which of two levels is further along; set by the app (state.ts). */
let order: (level: Level) => number = (level) => levelRank(DEFAULT_LEVELS, level);

export function setLevelOrder(rank: (level: Level) => number): void {
  order = rank;
}

/** A level's place in the reader's order (higher: further along). */
export function levelOrder(level: Level): number {
  return order(level);
}

export const vocabulary: Vocabulary = createVocabulary({ forms: levelForms, rank: (level) => order(level), tabs: 'hilight-words', left: formsLeft });

// A change HiLight keeps in Changes (a page turned, the rest of a chapter, a backup) marks the words it gave a level as
// HiLight's, with the word itself, so that this outlives the 30 days the change is kept (B-011, N-vocab-12).
onChangeKept((language, cause, words) => {
  if (cause !== 'read-past' && cause !== 'rest-of-chapter' && cause !== 'copy') return;
  const marked = words.filter((w) => w.after !== 0).map((w) => w.word);
  void vocabulary.markHow?.(language, marked, cause).then(() => markedByVersion.value++);
});
