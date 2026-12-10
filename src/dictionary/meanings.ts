import type { DictionaryEntry } from '../types';

/**
 * Whether an entry says what the word means, by its own lines or its dictionary form's, rather than only whose form it
 * is ("verb form of acordar"). An entry without meanings is treated like no entry wherever a definition is shown: the
 * sentence translation stands in for it.
 */
export function hasMeanings(entry: DictionaryEntry): boolean {
  return [...entry.definitions, ...(entry.lemmaDefinitions ?? [])].some((d) => !d.formOf);
}
