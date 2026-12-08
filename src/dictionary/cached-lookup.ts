/**
 * What the cache holds for a word as the panel and fetch-ahead ask for it, by how it is printed (see casing.ts),
 * without looking anything up. Apart from lookup.ts so that tests that stand in for lookups keep these.
 */
import type { DictionaryEntry } from '../types';
import { casingSource, lookupCasing, opensSentence } from './casing';
import { isDefinitionCached, memoryKey, remembers, sourceOf } from './definition-memory';

/**
 * What lookupWord would answer from this session's memory without waiting, for a word printed as `printed` (see
 * casing.ts); null when the session has not seen it.
 */
export function peekLookup(language: string, word: string, { printed, opening }: { printed?: string | undefined; opening?: boolean | undefined } = {}): DictionaryEntry | null {
  const casing = lookupCasing(language, word, printed, opening)?.casing ?? null;
  return remembers(memoryKey(casingSource(sourceOf(language).source, casing), language, word));
}

/** Whether lookupWord has the word's entry cached, for a word printed as `printed` (see casing.ts). */
export function isLookupCached(language: string, word: string, { printed, opening }: { printed?: string | undefined; opening?: boolean | undefined } = {}): Promise<boolean> {
  const casing = lookupCasing(language, word, printed, opening)?.casing ?? null;
  return isDefinitionCached(language, word, casingSource(sourceOf(language).source, casing));
}

/** The printed form and sentence start a word panel's lookup goes by: none for a form given to look up instead. */
export function printedForLookup(popup: { lookup?: string; printed?: string; context?: { printed: string; before: string } }): { printed?: string; opening?: boolean } {
  if (popup.lookup) return {};
  const printed = popup.context?.printed ?? popup.printed;
  if (printed === undefined) return {};
  return popup.context ? { printed, opening: opensSentence(popup.context.before) } : { printed };
}
