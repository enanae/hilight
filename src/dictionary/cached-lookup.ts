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
import { hasNoEntry, isDefinitionCached, memoryKey, remembers, sourceOf } from './definition-memory';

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
 * Where a word's definitions may be kept, for a list, which does not know how it was printed: the source, and the word
 * it is kept under. A word keeps the answer of the last way it was asked for: a German noun read in its sentence, that
 * of its capital, under the word in lower case. Looked for only as a list asks, it was not found, and every such row was
 * looked up anew and got its definition half a second late (2 Jan 2027).
 */
function keptUnder(language: string, word: string): [source: string, word: string][] {
  const { source } = sourceOf(language);
  const asAsked: [string, string][] = [[printSource(language, word), word], [source, word]];
  return capitalisesNouns(language) ? [...asAsked, [casingSource(source, 'capital'), word.toLocaleLowerCase(primaryLanguage(language))]] : asAsked;
}

/** The word's definitions if this session has read them, however the word was printed; null when it has not. */
export function peekKeptDefinition(language: string, word: string): DictionaryEntry | null {
  for (const [source, keptWord] of keptUnder(language, word)) {
    const entry = remembers(memoryKey(source, language, keptWord));
    if (entry) return entry;
  }
  return null;
}

/**
 * The word's definitions as a reader sees them, from this device alone, with HiLight's layers on top. Without those,
 * Vocabulary's list said "wool" for German wollen, whose page said "want (to)" (three visits of a simulated reader, 25 Dec 2026).
 */
export async function keptDefinition(language: string, word: string): Promise<DictionaryEntry | null> {
  // Before the layers are read, an entry this session remembers lacks them too.
  await loadLayers(language, word);
  for (const [source, keptWord] of keptUnder(language, word)) if (await isDefinitionCached(language, keptWord, source)) break;
  return peekKeptDefinition(language, word);
}

/** The printed form and sentence start a word panel's lookup goes by: none for a form given to look up instead. */
export function printedForLookup(popup: { lookup?: string; printed?: string; context?: { printed: string; before: string } }): { printed?: string; opening?: boolean; before?: string } {
  if (popup.lookup) return {};
  const printed = popup.context?.printed ?? popup.printed;
  if (printed === undefined) return {};
  return popup.context ? { printed, opening: opensSentence(popup.context.before), before: popup.context.before } : { printed };
}
