import type { DictionaryEntry } from '../types';

/**
 * Whether an entry says what the word means, by its own lines or its dictionary form's, rather than only whose form it
 * is ("verb form of acordar"). An entry without meanings is treated like no entry wherever a definition is shown: the
 * sentence translation stands in for it.
 */
export function hasMeanings(entry: DictionaryEntry): boolean {
  return [...entry.definitions, ...(entry.lemmaDefinitions ?? [])].some((d) => !d.formOf);
}

/**
 * Wiktionary's line for a phrase that also means just its words ({{&lit}}): "Used other than figuratively or
 * idiomatically: see ir, a." It points to the words; it is not a definition, and is never shown as one (Ane's
 * Warm-up card asked "iría a" as that line, 10 Dec 2026).
 */
const SEE_THE_WORDS = /^used other than (?:figuratively or idiomatically|as an idiom)\b/iu;

/** Whether a line only sends the reader to the phrase's words (SEE_THE_WORDS). */
export function onlyPointsToWords(text: string): boolean {
  return SEE_THE_WORDS.test(text.trim());
}
