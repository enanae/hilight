/**
 * Which word a level is saved under (vocabulary.ts): the word's dictionary form once the language's dictionary forms
 * are settled, the word itself before that. Until the table of forms is in use a dictionary form is a guess ("los",
 * taken for a form of el by an earlier lookup), and a level given then was saved under the guess: once the table came,
 * the word the reader had pressed showed no level, and one they never touched did (22 Dec 2026). So a level given
 * early stays on the word pressed, and goes to its dictionary form when that is known (settle).
 */
import { spellingKeyOf } from '../text/word-key';
import type { Level, WordLevel } from '../types';
import type { WordForms } from './vocabulary';
import { capitalisesNouns } from '../languages/writing';

/** A language's saved words in memory, with what is kept beside each. */
export interface SavedWords {
  words: Map<string, Level>;
  /** When each level was set. */
  dates: Map<string, number>;
  /** The forms kept apart from their dictionary form, with that form. */
  held: Map<string, string>;
}

export interface SavedUnder {
  /** The word whose level the given word shows. */
  keyOf(language: string, word: string): string;
  /** The word a level given to `word` is saved under, when `isSaved` tells the words saved so far. */
  savedAs(language: string, word: string, isSaved: (word: string) => boolean): string;
  /** The words with a level of their own that belong to `key`, and lose it when `key` is given one. */
  formsLosingTheirs(language: string, saved: SavedWords, key: string): string[];
  /** The dictionary forms that led to the levels just given, or taken away, are known after a reload and on the reader's next device. */
  keepForms(language: string, given: readonly WordLevel[]): void;
  /** Whether the language's dictionary forms are still a guess. */
  isGuess(language: string): boolean;
  /** Note a level the reader gives a word: kept on the word itself while the forms are a guess, else no longer kept there. */
  note(language: string, word: string, level: Level): void;
  /** An undo puts the word back as it was before its early level: it no longer waits. */
  drop(language: string, word: string): void;
  /** Whether the word was given a level while the forms were a guess, and still waits for its dictionary form. */
  waits(language: string, word: string): boolean;
  /**
   * The dictionary forms are settled: each level given early goes to its word's dictionary form, in the order given
   * and with its date. `apply` changes the words in memory and notes the change for the next write.
   */
  settle(language: string, saved: SavedWords, apply: (entries: WordLevel[]) => void): void;
}

/**
 * The spelling a word is saved in, of a word given as the dictionary writes it: a German noun is saved in lower case
 * (word-key.ts), and a table of forms, a family or a definition names it with its capital. Asked for and saved as
 * Schwester, the word schwester showed no level and was saved a second time (25 Dec 2026). A word saved with its
 * capital before that is still found under it. Other languages keep the capital of a name, and are left as they are.
 */
export function keptSpelling(saved: ReadonlyMap<string, Level> | undefined, language: string, word: string): string {
  return !capitalisesNouns(language) || saved?.has(word) ? word : spellingKeyOf(word, language);
}

export function createSavedUnder(forms: WordForms | undefined): SavedUnder {
  /** Per language, the words given a level early, with it, in the order given. */
  const early = new Map<string, Map<string, Level>>();
  const isGuess = (language: string) => forms?.settled?.(language) === false;
  const waits = (language: string, word: string) => early.get(language)?.has(word) === true;
  const keyOf = (language: string, word: string) => (forms && !waits(language, word) ? forms.formOf(language, word) : word);
  const savedAs: SavedUnder['savedAs'] = (language, word, isSaved) =>
    forms?.markedAs && !waits(language, word) ? forms.markedAs(language, word, isSaved) : keyOf(language, word);

  const formsLosingTheirs: SavedUnder['formsLosingTheirs'] = (language, { words, held }, key) => {
    if (!forms) return [];
    const apart = [...held].filter(([, to]) => to === key).map(([form]) => form);
    // Only forms with a level of their own are asked which word they follow (a table gives a verb a hundred forms).
    const saved = (forms.relatedForms?.(language, key) ?? forms.formsOf(language, key)).filter((form) => words.has(form));
    const isSaved = (word: string) => word === key || words.has(word);
    const following = saved.filter((form) => savedAs(language, form, isSaved) === key);
    return [...new Set([...apart, ...following])].filter((form) => form !== key && words.has(form));
  };

  const keepForms: SavedUnder['keepForms'] = (language, given) => {
    for (const { word } of given) forms?.keep(language, word);
  };

  return {
    keyOf,
    keepForms,
    savedAs,
    formsLosingTheirs,
    isGuess,
    waits,

    note(language, word, level) {
      early.get(language)?.delete(word);
      if (!isGuess(language)) return;
      const given = early.get(language) ?? new Map<string, Level>();
      early.set(language, given.set(word, level));
    },

    drop(language, word) {
      early.get(language)?.delete(word);
    },

    settle(language, saved, apply) {
      const given = early.get(language);
      if (!given || isGuess(language)) return;
      early.delete(language);
      const dates = new Map([...given.keys()].map((word) => [word, saved.dates.get(word)]));
      // Taken off the words first: a level of its own would make a word its own dictionary form.
      apply([...given.keys()].map((word) => ({ word, level: 0 })));
      for (const [word, level] of given) {
        const at = dates.get(word);
        const key = savedAs(language, word, (other) => saved.words.has(other));
        const cleared = formsLosingTheirs(language, saved, key);
        for (const form of [...cleared, ...(key === word ? [] : [word])]) {
          saved.dates.delete(form);
          saved.held.delete(form);
        }
        if (level === 0) saved.dates.delete(key);
        else if (at !== undefined) saved.dates.set(key, at);
        apply([...cleared.map((form) => ({ word: form, level: 0 as Level })), { word: key, level }]);
        keepForms(language, [{ word, level }]);
      }
    },
  };
}
