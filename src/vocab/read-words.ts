/** A language's saved words are read from the database into memory, and read again when another tab has stored some. */
import { reportStorageProblem } from '../storage';
import type { Level, VocabChange, VocabRow, WordLevel } from '../types';
import { keepBeforeForms } from './before-forms';
import { loadScripts } from './both-scripts';
import { DatabaseBlockedError, getWordRows, getWords } from './db';
import type { Consolidate } from './join-forms';
import type { StoredElsewhere } from './other-tabs';
import type { UnsavedChanges } from './unsaved-changes';
import type { WordForms } from './vocabulary';
import { changedOf, type WordsInMemory } from './words-in-memory';

interface Needs {
  forms: WordForms | undefined;
  memory: WordsInMemory;
  unsaved: UnsavedChanges;
  consolidate: Consolidate;
  notify(change: VocabChange): void;
}

export interface WordReader {
  /** The language's words in memory, read first when they are not (or could not be). */
  wordsOf(language: string): Promise<Map<string, Level>>;
  /** The read of a language's words that is under way, if any. */
  readInFlight(language: string): Promise<Map<string, Level>> | undefined;
  /** Take in the words another tab stored. */
  takeStoredElsewhere(told: StoredElsewhere): Promise<void>;
}

export function createWordReader({ forms, memory, unsaved, consolidate, notify }: Needs): WordReader {
  const { loaded, unread, hows, datesOf, take, apply, formsShowing, keepApart } = memory;
  /** Reads in flight, by language. */
  const reading = new Map<string, Promise<Map<string, Level>>>();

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
      [rows] = await Promise.all([getWords(language), forms?.load(language), loadScripts(language)]);
    } catch (error) {
      if (!unread.has(language)) console.error('[hilight] could not read saved words:', error);
      unread.add(language);
      reportStorageProblem(error instanceof DatabaseBlockedError ? 'blocked' : 'unavailable');
      const words = before ?? new Map<string, Level>();
      take(language, words);
      return words;
    }
    keepBeforeForms(forms, language, rows);
    hows.read(language, rows, unsaved.of(language));
    // The stored words, with this session's changes that are not stored yet on top.
    const words = new Map(rows.map((row) => [row.word, row.level]));
    const known = datesOf(language);
    for (const row of rows) {
      const at = changedOf(row);
      if (at !== undefined && !known.has(row.word)) known.set(row.word, at);
    }
    apply(words, Array.from(unsaved.of(language) ?? [], ([word, level]) => ({ word, level })));
    take(language, words);
    const wasUnread = unread.delete(language);
    // Rows of printed forms whose dictionary form is known now (words saved before levels followed it, or rows of an imported file).
    const tidied = consolidate(language, words, [...words.keys()]);
    if (wasUnread) {
      const shown = before ?? new Map<string, Level>();
      const appeared = [...words].filter(([word, level]) => shown.get(word) !== level).map(([word, level]) => ({ word, level }));
      await unsaved.flush(language);
      if (appeared.length > 0 || tidied) notify({ language, entries: appeared, ...(tidied && { forms: tidied.forms, moved: tidied.moved, merged: tidied.merged, joined: true }) });
    } else if (tidied) {
      await unsaved.flush(language);
      notify({ language, ...tidied, joined: true });
    }
    return words;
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
    const waiting = unsaved.of(language);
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
    keepApart(language, entries);
    const changedWords = new Set(entries.map((e) => e.word));
    const shown = formsShowing(language, changedWords, changedWords);
    notify({ language, entries, elsewhere: true, ...(shown.length > 0 && { forms: shown }) });
  }

  return { wordsOf, readInFlight: (language) => reading.get(language), takeStoredElsewhere };
}
