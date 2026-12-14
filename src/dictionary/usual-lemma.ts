import { formTable, lookUpForms } from '../forms/registry';
import type { DictionaryEntry } from '../types';

/**
 * The entry with the dictionary form the language's table of forms takes the word for as its lemma. Wiktionary orders
 * a page's parts by kind of word, adjectives before nouns, so "rocas" ("feminine plural of roco; plural of roca") was
 * read as the rare adjective roco, "old", not as rocks (Ane, 10 Dec 2026). The table knows the usual one (counted in
 * real text where usual.ts has a list), so its choice comes before the page's order and before the commonest-words
 * list entryFrom goes by.
 *
 * The table's choice is taken when the entry's form lines name it, and also when they do not but the table knows the
 * word as a form of the one they name too: the page then lacks the usual reading. Italian "piccole" was "plural of
 * piccola" alone, "a small glass of beer", where the table has it first as a form of piccolo, "small"; Polish "długa"
 * was only dług, "debt" (held-out check, 14 Dec 2026). Not a capitalised form for a word in lower case. The entry as
 * it is when the table knows neither, or is not loaded.
 */
export function withUsualLemma(language: string, entry: DictionaryEntry): DictionaryEntry {
  if (entry.lemma === undefined) return entry;
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, entry.word);
  if (!answer) return entry;
  const usual = answer.candidates[0] ?? answer.self;
  if (usual === entry.lemma || usual === entry.word) return entry;
  const named = entry.definitions.some((d) => d.formOf && d.lemma === usual);
  // A word in lower case is not a form of one written with a capital: German "spiele" in "wenn ich spiele" is spielen,
  // though the table puts the noun Spiel first.
  const sameCase = usual.toLocaleLowerCase() === usual || entry.word.toLocaleLowerCase() !== entry.word;
  const knownAsBoth = sameCase && answer.candidates.includes(entry.lemma);
  return named || knownAsBoth ? { ...entry, lemma: usual } : entry;
}
