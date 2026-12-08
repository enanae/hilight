/**
 * What the cache holds for a word as the panel and fetch-ahead ask for it, by how it is printed (see casing.ts and arabic-vowels.ts),
 * without looking anything up. Apart from lookup.ts so that tests that stand in for lookups keep these.
 */
import type { DictionaryEntry } from '../types';
import { vowelledPrint, vowelSource } from './arabic-vowels';
import { casingSource, lookupCasing, opensSentence } from './casing';
import { isDefinitionCached, memoryKey, remembers, sourceOf } from './definition-memory';

type Print = { printed?: string | undefined; opening?: boolean | undefined };

/** The cache source of a lookup of a word printed as `printed`: by its capital (casing.ts) or its vowels (arabic-vowels.ts). */
export function printSource(language: string, word: string, { printed, opening }: Print = {}): string {
  const casing = lookupCasing(language, word, printed, opening)?.casing ?? null;
  return vowelSource(casingSource(sourceOf(language).source, casing), vowelledPrint(language, printed));
}

/**
 * What lookupWord would answer from this session's memory without waiting, for a word printed as `printed` (see
 * casing.ts); null when the session has not seen it.
 */
export function peekLookup(language: string, word: string, print: Print = {}): DictionaryEntry | null {
  return remembers(memoryKey(printSource(language, word, print), language, word));
}

/** Whether lookupWord has the word's entry cached, for a word printed as `printed` (see casing.ts). */
export function isLookupCached(language: string, word: string, print: Print = {}): Promise<boolean> {
  return isDefinitionCached(language, word, printSource(language, word, print));
}

/** The printed form and sentence start a word panel's lookup goes by: none for a form given to look up instead. */
export function printedForLookup(popup: { lookup?: string; printed?: string; context?: { printed: string; before: string } }): { printed?: string; opening?: boolean } {
  if (popup.lookup) return {};
  const printed = popup.context?.printed ?? popup.printed;
  if (printed === undefined) return {};
  return popup.context ? { printed, opening: opensSentence(popup.context.before) } : { printed };
}
