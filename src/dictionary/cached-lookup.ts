/**
 * What the cache holds for a word as the panel and fetch-ahead ask for it, by how it is printed (see casing.ts and arabic-vowels.ts),
 * without looking anything up. Apart from lookup.ts so that tests that stand in for lookups keep these.
 */
import type { DictionaryEntry, LookupResult } from '../types';
import { presentAfter, vowelledPrint, vowelSource } from './arabic-vowels';
import { casingSource, lookupCasing, opensSentence } from './casing';
import { primaryLanguage } from '../text/word-key';
import { capitalisesNouns } from '../languages/writing';
import { loadLayers } from './definition-layers';
import { cachedDefinition, hasNoEntry, isDefinitionCached, memoryKey, remembers, sourceOf } from './definition-memory';

/** How a word is printed: its text, whether it opens a sentence, and the text before it in its sentence. */
type Print = { printed?: string | undefined; opening?: boolean | undefined; before?: string | undefined };

/** The cache source of a lookup of a word printed as `printed`: by its capital (casing.ts) or its vowels (arabic-vowels.ts). */
export function printSource(language: string, word: string, { printed, opening, before }: Print = {}): string {
  const casing = lookupCasing(language, word, printed, opening, before)?.casing ?? null;
  return vowelSource(casingSource(sourceOf(language).source, casing), vowelledPrint(language, printed), presentAfter(language, before));
}

/**
 * What lookupWord would answer from this session's memory without waiting, for a word printed as `printed` (see
 * casing.ts); null when the session has not seen it.
 */
export function peekLookup(language: string, word: string, print: Print = {}): DictionaryEntry | null {
  return remembers(memoryKey(printSource(language, word, print), language, word));
}

/** The same as an answer: "not found" too, when the dictionary has said so in this session. */
export function peekAnswer(language: string, word: string, print: Print = {}): LookupResult | null {
  const entry = peekLookup(language, word, print);
  if (entry) return { ok: true, entry };
  return hasNoEntry(memoryKey(printSource(language, word, print), language, word)) ? { ok: false, reason: 'not-found' } : null;
}

/** Whether lookupWord has the word's entry cached, for a word printed as `printed` (see casing.ts). */
export function isLookupCached(language: string, word: string, print: Print = {}): Promise<boolean> {
  return isDefinitionCached(language, word, printSource(language, word, print));
}

/**
 * Every place a word's definitions may be kept in, for a list, which does not know how the word was printed: the source,
 * and the word as it is kept. A word keeps the answer of the last way it was asked for: a German noun read in a book,
 * that of its capital, under the word in lower case. Looked for only as a list asks, it was not found, and every such row
 * was looked up anew and got its definition half a second late (2 Jan 2027).
 */
function placesKept(language: string, word: string): { source: string; kept: string }[] {
  const { source } = sourceOf(language);
  if (!capitalisesNouns(language)) return [{ source, kept: word }];
  const sources = [casingSource(source, 'either'), source, casingSource(source, 'capital')];
  const spellings = new Set([word, word.toLocaleLowerCase(primaryLanguage(language))]);
  return [...spellings].flatMap((kept) => sources.map((of) => ({ source: of, kept })));
}

/** The word's definitions if this session has read them, however the word was printed; null when it has not. */
export function peekKeptDefinition(language: string, word: string): DictionaryEntry | null {
  for (const { source, kept } of placesKept(language, word)) {
    const entry = remembers(memoryKey(source, language, kept));
    if (entry) return entry;
  }
  return null;
}

/** Reads the definitions this device keeps of the words of a list, so that peekKeptDefinition finds them. */
export async function readKeptDefinitions(language: string, words: readonly string[]): Promise<void> {
  const unread = words.filter((word) => !peekKeptDefinition(language, word));
  await Promise.all(unread.flatMap((word) => placesKept(language, word).map(({ source, kept }) => isDefinitionCached(language, kept, source))));
}

/**
 * The word's definitions as a reader sees them, from this device alone, with HiLight's layers on top. Without those,
 * Vocabulary's list said "wool" for German wollen, whose page said "want (to)" (three visits of a simulated reader, 25
 * Dec 2026). They are not put in memory: a search goes through thousands of words, and would push out the book's own.
 */
export async function keptDefinition(language: string, word: string): Promise<DictionaryEntry | null> {
  // Before the layers are read, an entry this session remembers lacks them too.
  await loadLayers(language, word);
  const places = placesKept(language, word);
  const read = async () => (await Promise.all(places.map(({ source, kept }) => cachedDefinition(language, kept, source)))).find((entry) => entry !== null);
  return peekKeptDefinition(language, word) ?? (await read()) ?? null;
}

/** The printed form and sentence start a word panel's lookup goes by: none for a form given to look up instead. */
export function printedForLookup(popup: { lookup?: string; printed?: string; context?: { printed: string; before: string } }): { printed?: string; opening?: boolean; before?: string } {
  if (popup.lookup) return {};
  const printed = popup.context?.printed ?? popup.printed;
  if (printed === undefined) return {};
  return popup.context ? { printed, opening: opensSentence(popup.context.before), before: popup.context.before } : { printed };
}
