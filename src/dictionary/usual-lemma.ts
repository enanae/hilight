import { tableForm } from '../forms/registry';
import type { DictionaryEntry } from '../types';

/**
 * The entry with the dictionary form the language's table of forms takes the word for as its lemma, when the entry's
 * form lines name that one too. Wiktionary orders a page's parts by kind of word, adjectives before nouns, so "rocas"
 * ("feminine plural of roco; plural of roca") was read as the rare adjective roco, "old", not as rocks (Ane,
 * 10 Dec 2026). The table knows the usual one (counted in real text where usual.ts has a list), so its choice comes
 * before the page's order and before the commonest-words list entryFrom goes by. The entry as it is when the table
 * names none of its forms, or is not loaded.
 */
export function withUsualLemma(language: string, entry: DictionaryEntry): DictionaryEntry {
  if (entry.lemma === undefined) return entry;
  const usual = tableForm(language, entry.word);
  if (!usual || usual === entry.lemma || usual === entry.word) return entry;
  const named = entry.definitions.some((d) => d.formOf && d.lemma === usual);
  return named ? { ...entry, lemma: usual } : entry;
}
