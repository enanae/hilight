/**
 * What the rest of the app hears about lookups: each entry read or looked up, and how many lookups the reader asked for
 * are running, so that fetch-ahead.ts gives way to them. It imports no other code: the words' levels listen from the
 * start page on (src/phrases/forms.ts), and through definition-memory.ts that page loaded the whole dictionary.
 */
import type { DictionaryEntry } from '../types';

type EntryListener = (language: string, word: string, entry: DictionaryEntry) => void;

const entryListeners = new Set<EntryListener>();

/** Tell of an entry read or looked up: the language, the word it was asked for, the entry. */
export function tellOfEntry(language: string, word: string, entry: DictionaryEntry): void {
  for (const listener of [...entryListeners]) listener(language, word, entry);
}

/**
 * Hear of every entry this session reads from the cache or looks up, with the
 * word it was asked for (the saved phrases learn dictionary forms from it,
 * src/phrases/forms.ts). Returns a function that stops listening.
 */
export function onRemembered(listener: EntryListener): () => void {
  entryListeners.add(listener);
  return () => {
    entryListeners.delete(listener);
  };
}

/** Lookups running that the reader asked for (not fetch-ahead's), and who wants to hear when that number changes. */
let foreground = 0;
const foregroundListeners = new Set<(running: number) => void>();

export function changeForeground(by: 1 | -1): void {
  foreground += by;
  for (const listener of [...foregroundListeners]) listener(foreground);
}

/** How many lookups the reader asked for are running (popup, vocabulary detail, practice card). */
export function foregroundLookups(): number {
  return foreground;
}

/** Hear when a lookup the reader asked for starts or ends. */
export function onForegroundLookups(listener: (running: number) => void): () => void {
  foregroundListeners.add(listener);
  return () => {
    foregroundListeners.delete(listener);
  };
}
