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
 * A level belongs to a word's dictionary form where one is known (see WordForms): it is stored as the row of the
 * dictionary form, and every printed form with that dictionary form shows it. A printed form whose dictionary form is
 * not known keeps a row of its own, as before. When a printed form that has a row of its own gets a known dictionary
 * form, its level moves to the dictionary form (join-forms.ts). When the forms of one word have different levels, the
 * level the reader set last wins (else the one further along in the reader's order), and the change says so (`merged`),
 * so that the app can offer one undo (Ane, 10 Dec: forms that HiLight finds to be one word join at once). Rows just
 * brought in from a backup or another device are the exception: there each form keeps and shows its own level (`apart`)
 * until the reader is asked, at a chapter's end, and matches them (`matchForms`), or leaves them as they are (`left`),
 * which keeps them apart from then on.
 */
import { DEFAULT_LEVELS, levelRank } from '../levels/config';
import type { Level, VocabChange, VocabRow, WordHow, WordLevel } from '../types';
import { onChangeKept } from './changes';
import { formsLeft } from './forms-left';
import { createConsolidate, followForms } from './join-forms';
import { levelForms } from './level-forms';
import { markedByVersion } from './marked-by';
import { openOtherTabs } from './other-tabs';
import { putBack } from './put-back';
import { createWordReader } from './read-words';
import { keptSpelling } from './saved-under';
import type { SavedLevels } from '../phrases/forms';
import { createUnsavedChanges } from './unsaved-changes';
import { createWordsInMemory, levelsBefore } from './words-in-memory';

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
   * Words whose forms have different levels, kept apart until the reader matches them: each dictionary form, with its
   * printed forms that keep a level of their own. A level set on any of them gives them all that level.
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

/** Date each changed level: with the date given for it, where one is (undefined: no date), else now. A word with no level has none. */
function setDates(dates: Map<string, number>, changed: readonly WordLevel[], given: ReadonlyMap<string, number | undefined>): void {
  const now = Date.now();
  for (const { word, level } of changed) {
    const at = given.has(word) ? given.get(word) : now;
    if (level === 0 || at === undefined) dates.delete(word);
    else dates.set(word, at);
  }
}

/** A language's words as rows, one at a time. */
function* rowsOf(words: ReadonlyMap<string, Level> | undefined): Generator<WordLevel> {
  for (const [word, level] of words ?? []) yield { word, level };
}

export function createVocabulary({ forms, rank = (level) => levelRank(DEFAULT_LEVELS, level), tabs, left = () => new Set() }: VocabularyOptions = {}): Vocabulary {
  const memory = createWordsInMemory(forms, rank);
  const { loaded, unread, under, hows, scripts, held, heldOf, datesOf, keyOf, shownLevel, apply, formsShowing, rowOf } = memory;
  const listeners = new Set<(change: VocabChange) => void>();

  function notify(given: VocabChange): void {
    const change = scripts.told(given);
    for (const listener of [...listeners]) listener(change);
  }

  const otherTabs = openOtherTabs(tabs, (told) => void reader.takeStoredElsewhere(told));
  const unsaved = createUnsavedChanges({ couldNotRead: (language) => unread.has(language), rowOf, onStored: otherTabs.tell });
  const { remember, flush } = unsaved;

  const consolidate = createConsolidate({ forms, left, rank, memory, unsaved });
  const reader = createWordReader({ forms, memory, unsaved, consolidate, notify });
  const { wordsOf } = reader;
  followForms({ forms, memory, unsaved, consolidate, readInFlight: reader.readInFlight, notify });

  /** Forms with a level of their own, of words the reader leaves as they are (forms-left.ts), show it from now on. */
  function keepApart(language: string, given: readonly WordLevel[]): void {
    const leftAlone = left(language);
    for (const { word, level } of given) {
      const key = keyOf(language, word);
      if (level !== 0 && key !== word && leftAlone.has(key)) heldOf(language).set(word, key);
    }
  }

  return {
    load: (language) => wordsOf(language).then(() => undefined),

    level(language, word) {
      const words = loaded.get(language);
      return words ? shownLevel(language, words, keptSpelling(words, language, word)) : 0;
    },

    levelWord: (language, word) => scripts.levelKey(language, keptSpelling(loaded.get(language), language, word)),

    saved: (language) => [...rowsOf(loaded.get(language))],
    eachSaved: (language) => rowsOf(loaded.get(language)),

    changedAt(language, word) {
      return loaded.get(language)?.has(word) ? datesOf(language).get(word) : undefined;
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
      // An undo of joined forms (changes.ts) gives each its own level again: they are kept apart from now on.
      if (exact) keepApart(language, next);
      // A word whose level was taken away shows none: not that of another word its spelling may be a form of.
      if (!exact) for (const { word, level } of entries) if (level === 0 && shownLevel(language, words, word) !== 0) forms?.keepItself?.(language, word);
      // Told before it is stored: the page shows a level the moment it is set (a mark is drawn on the word as the
      // reader presses), not after the database's write, which takes 20 to 150 ms on a phone and landed in the middle
      // of the mark's motion. A write that fails is reported (saveFailed) and its changes are kept for the next one, so
      // the level shown stays the one this session holds.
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

    // Only a backup or a word list needs it, so the start page does not wait for it (tests/start-page-imports.test.ts).
    async importRows(rows, how) {
      const { createImport } = await import('./import-rows');
      return createImport({ rank, memory, unsaved, otherTabs, reader, consolidate, notify })(rows, how);
    },

    exportRows: (language) => [...rowsOf(loaded.get(language))].flatMap(({ word, level }) => (level === 0 ? [] : [rowOf(language, word, level)])),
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
  // `only`: these words alone, as the list of words changed undoes one row.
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
