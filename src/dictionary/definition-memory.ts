/**
 * What this session knows about definitions without waiting: entries read
 * from the cache (IndexedDB) or looked up, kept in memory so that a popup can
 * show a cached entry in its first frame; and how many lookups the reader
 * asked for are running, so that fetch-ahead.ts gives way to them. Apart from
 * lookup.ts so that the components and fetch-ahead can use it while tests
 * replace lookupWord.
 */
import { lettersLast } from './letter-names';
import type { DictionaryEntry } from '../types';
import { getDefinition } from '../vocab/db';
import { getDictionarySetting } from './settings';
import { withLemmaDefinitionsOfItsKind } from './wiktionary';

/** The cache key for Wiktionary entries. The number goes up when the shape of an entry changes, so entries cached in the old shape are fetched again. */
export const WIKTIONARY_SOURCE = 'wiktionary:9';

/** Where a language's definitions come from: the cache's source key, and the custom address when there is one. */
export function sourceOf(language: string): { source: string; template: string | null } {
  const custom = getDictionarySetting(language);
  return { source: custom ? `custom:${custom.customUrl}` : WIKTIONARY_SOURCE, template: custom?.customUrl ?? null };
}

/**
 * Whether an entry was cached with a word of an "only used in" phrase as its dictionary form: before 10 Dec 2026,
 * escabullía ("only used in me escabullía, … of escabullirse") was saved as a form of the pronoun me. Such an entry
 * is looked up again rather than shown.
 */
function namesPhraseAsLemma(entry: DictionaryEntry): boolean {
  return entry.definitions.some((d) => d.formOf && d.lemma && /^only used in /u.test(d.text) && !d.text.includes(` of ${d.lemma}`));
}

/** The cached entry of a word from IndexedDB, or null; a storage failure counts as not cached. */
/** The entry with letter names after its other senses (letter-names.ts). */
function withLettersLast(entry: DictionaryEntry): DictionaryEntry {
  return { ...entry, definitions: lettersLast(entry.definitions), ...(entry.lemmaDefinitions && { lemmaDefinitions: lettersLast(entry.lemmaDefinitions) }) };
}

export async function cachedEntry(language: string, word: string, source: string): Promise<DictionaryEntry | null> {
  try {
    const entry = await getDefinition(language, word, source);
    if (entry && namesPhraseAsLemma(entry)) return null;
    // Entries cached before their dictionary form's definitions were narrowed to the form's kind are narrowed here, and
    // letter names go last in entries kept before they did.
    return entry && withLettersLast(withLemmaDefinitionsOfItsKind(entry));
  } catch {
    return null;
  }
}

/** How many entries the memory keeps; the one used longest ago goes first. */
const REMEMBERED_MAX = 1000;
const remembered = new Map<string, DictionaryEntry>();

export const memoryKey = (source: string, language: string, word: string) => `${source}\n${language}\n${word}`;

export function remembers(key: string): DictionaryEntry | null {
  return remembered.get(key) ?? null;
}

/** Who hears of every entry read or looked up: the language, the word it was asked for, the entry. */
const entryListeners = new Set<(language: string, word: string, entry: DictionaryEntry) => void>();

export function remember(key: string, entry: DictionaryEntry): void {
  remembered.delete(key);
  remembered.set(key, entry);
  if (remembered.size > REMEMBERED_MAX) remembered.delete(remembered.keys().next().value!);
  const [, language, word] = key.split('\n');
  if (language !== undefined && word !== undefined) for (const listener of [...entryListeners]) listener(language, word, entry);
}

/**
 * Hear of every entry this session reads from the cache or looks up, with the
 * word it was asked for (the saved phrases learn dictionary forms from it,
 * src/phrases/forms.ts). Returns a function that stops listening.
 */
export function onRemembered(listener: (language: string, word: string, entry: DictionaryEntry) => void): () => void {
  entryListeners.add(listener);
  return () => {
    entryListeners.delete(listener);
  };
}

/**
 * The cached entry of a word if this session has already read or stored it,
 * without waiting: what lookupWord would return from its cache. Null when
 * the session has not seen it (it may still be in IndexedDB).
 */
export function peekDefinition(language: string, word: string): DictionaryEntry | null {
  return remembers(memoryKey(sourceOf(language).source, language, word));
}

/** Whether the word's entry is cached; a cached entry is also put in memory, so that peekDefinition finds it. */
export async function isDefinitionCached(language: string, word: string, source = sourceOf(language).source): Promise<boolean> {
  const key = memoryKey(source, language, word);
  if (remembered.has(key)) return true;
  const hit = await cachedEntry(language, word, source);
  if (hit) remember(key, hit);
  return hit !== null;
}

/** Forget the memory of definitions, for tests. */
export function forgetRemembered(): void {
  remembered.clear();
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
