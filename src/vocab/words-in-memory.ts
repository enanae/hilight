/**
 * The saved words of each language in memory, with what is kept beside them: when each level was set, how the word got
 * it, and which printed forms are kept apart from their dictionary form. The parts of the vocabulary (vocabulary.ts)
 * share it: read-words.ts fills it from the database, join-forms.ts moves levels to dictionary forms, and import-rows.ts
 * adds a file's rows.
 */
import type { StoredLevel, Level, VocabRow, WordLevel } from '../types';
import { scriptsSharingLevels } from './both-scripts';
import { createSavedUnder, type SavedUnder } from './saved-under';
import type { DatedWordLevel, WordForms } from './vocabulary';
import { createWordHows, type WordHows } from './word-hows';

export interface WordsInMemory {
  /** Each language read so far, with the level of every saved word. */
  loaded: Map<string, Map<string, Level>>;
  /** Languages whose saved words could not be read: their map holds only this session's changes. */
  unread: Set<string>;
  /** Which word a level is saved under, and the levels given before that is known. */
  under: SavedUnder;
  /** Per language, how each word got its level, where that is kept (B-011). */
  hows: WordHows;
  /** The levels that Chinese 書 and 书 share. */
  scripts: ReturnType<typeof scriptsSharingLevels>;
  /** Per language, the printed forms kept apart from their dictionary form, each with that form (Vocabulary.apart). */
  held: Map<string, Map<string, string>>;
  heldOf(language: string): Map<string, string>;
  /** Per language, when each saved word's level was last set, where that is known. */
  datesOf(language: string): Map<string, number>;
  keyOf(language: string, word: string): string;
  /** The level a word shows: its own while it is kept apart from its dictionary form, else its dictionary form's. */
  shownLevel(language: string, words: Map<string, Level>, word: string): Level;
  /** Take a language's words into memory, in place of those there. */
  take(language: string, words: Map<string, Level>): void;
  /** Change levels in memory (0 forgets the word). */
  apply(words: Map<string, Level>, entries: readonly WordLevel[]): void;
  /** Rows were given to these words one by one: forms of a word left as it is (forms-left.ts) show their own from now on. */
  keepApart(language: string, given: readonly WordLevel[]): void;
  /** The printed forms that show the level of the given words, apart from the words themselves. */
  formsShowing(language: string, words: Iterable<string>, except: ReadonlySet<string>): string[];
  /** A saved word as it is stored: with its date and `how` where they are kept. */
  rowOf(language: string, word: string, level: StoredLevel): VocabRow;
}

/** A row's date of its last change, when it holds a sound one. */
export function changedOf(row: { changed?: unknown }): number | undefined {
  const at = row.changed;
  return typeof at === 'number' && Number.isFinite(at) && at > 0 ? at : undefined;
}

/** The levels words had before a change, each with its date, so that putting it back (an undo, undoSet) puts the date back too. */
export function levelsBefore(changed: readonly (readonly [string, { before: Level }])[], dates: ReadonlyMap<string, number>): DatedWordLevel[] {
  return changed.map(([word, { before }]) => {
    const at = dates.get(word);
    return before !== 0 && at !== undefined ? { word, level: before, changed: at } : { word, level: before };
  });
}

export function createWordsInMemory(forms: WordForms | undefined, rank: (level: Level) => number, left: (language: string) => ReadonlySet<string>): WordsInMemory {
  const loaded = new Map<string, Map<string, Level>>();
  /** Goes up whenever a word is saved or forgotten, or a language's words are read: the forms keep answers until it does. */
  let savedChanged = 0;
  const under = createSavedUnder(forms);
  const { keyOf } = under;
  const dates = new Map<string, Map<string, number>>();
  const datesOf = (language: string): Map<string, number> => {
    let found = dates.get(language);
    if (!found) dates.set(language, (found = new Map()));
    return found;
  };
  const hows = createWordHows();
  const unread = new Set<string>();
  const held = new Map<string, Map<string, string>>();
  const heldOf = (language: string): Map<string, string> => {
    let found = held.get(language);
    if (!found) held.set(language, (found = new Map()));
    return found;
  };
  const shownLevel = (language: string, words: Map<string, Level>, word: string): Level => {
    if (under.waits(language, word)) return words.get(word) ?? 0;
    const own = held.get(language)?.has(word) || under.isGuess(language) ? words.get(word) : undefined;
    // A form with a row of its own whose dictionary form has none (not joined yet: the table of forms is still on its
    // way, or its forms are kept apart) shows its own level, never Unknown (a Learning word drawn Unknown).
    return own ?? words.get(keyOf(language, word)) ?? words.get(word) ?? scripts.level(language, words, keyOf(language, word)) ?? 0;
  };

  const scripts = scriptsSharingLevels(rank, (language) => loaded.get(language), (language, word) => keyOf(language, word)); // Chinese 書 and 书

  const rowOf = (language: string, word: string, level: StoredLevel): VocabRow => {
    const changed = dates.get(language)?.get(word);
    return hows.row(changed === undefined ? { language, word, level } : { language, word, level, changed });
  };

  function apply(words: Map<string, Level>, entries: readonly WordLevel[]): void {
    for (const { word, level } of entries) {
      if (words.has(word) === (level === 0)) savedChanged++;
      if (level === 0) words.delete(word);
      else words.set(word, level);
    }
  }

  function take(language: string, words: Map<string, Level>): void {
    loaded.set(language, words);
    savedChanged++;
  }

  function keepApart(language: string, given: readonly WordLevel[]): void {
    const leftAlone = left(language);
    for (const { word, level } of given) {
      const key = keyOf(language, word);
      if (level !== 0 && key !== word && leftAlone.has(key)) heldOf(language).set(word, key);
    }
  }

  function formsShowing(language: string, words: Iterable<string>, except: ReadonlySet<string>): string[] {
    if (!forms) return [];
    const result = new Set<string>();
    for (const word of words) for (const form of forms.relatedForms?.(language, word) ?? forms.formsOf(language, word)) if (!except.has(form)) result.add(form);
    return [...result];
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

  return { loaded, unread, under, hows, scripts, held, heldOf, datesOf, keyOf, shownLevel, take, apply, keepApart, formsShowing, rowOf };
}
