import { shortVowelsLeftOut } from '../languages/writing';
import { formTable, lookUpForms } from '../forms/registry';
import type { DictionaryEntry } from '../types';
import { loadUsualForms } from '../forms/usual';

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
 * was only dług, "debt" (held-out check, 14 Dec 2026). Not a capitalised form for a word in lower case, and not one sharing
 * fewer first letters with the word than the page's. The entry as it is when the table knows neither, or is not
 * loaded.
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
  // Nor one that explains less of the word than the page's: Turkish "kazanı" (the pot, accusative) is kazan, though the
  // table also lists it under the commoner kaza, "accident" (round 7 check, 14 Dec 2026).
  // One counted in real text needs no such proof (Danish "synet" is syn, "sight", though its page names only the verb
  // syne), unless the page's word is itself a form of it: Spanish "abiertas" stays under abierto, "open", not abrir, "to open".
  const countedAsAnother = answer.counted === true && lookUpForms(table, language, entry.lemma)?.candidates[0] !== usual;
  const asLong = countedAsAnother || sharedStart(usual, entry.word) >= sharedStart(entry.lemma, entry.word);
  // Without short vowels, one spelling is several words, and the table's order says nothing about which is usual: Arabic
  // الشركات, "the companies", is listed first under شرك, "trap" (seen after round 7, 15 Dec 2026). The dictionary page
  // read the same spelling, so there only a page that names the table's choice gives way to it.
  const knownAsBoth = sameCase && asLong && !shortVowelsLeftOut(language) && answer.candidates.includes(entry.lemma);
  return named || knownAsBoth ? { ...entry, lemma: usual } : entry;
}

/**
 * The dictionary word an unvowelled spelling usually is, where that is another word than the one its own page or its
 * letters lead to, or null: كتبت "she wrote" is كتب, not تبت "Tibet" with ك "like"; النساء is "women", not a form of
 * نسأ "longevity". Counted in modern text (src/forms/usual/ar.txt, 23 Dec 2026). Other languages' lists only
 * reorder their table of forms: their own page names the word, and withUsualLemma chooses among those it names.
 */
export async function usualWordWithoutVowels(language: string, spelling: string): Promise<string | null> {
  if (!shortVowelsLeftOut(language)) return null;
  const usual = await loadUsualForms(language);
  const word = usual.get(spelling) ?? usual.get(spelling.replace(BEFORE_A_PRESENT_VERB, ''));
  return word === undefined || word === spelling ? null : word;
}

/** "And" and the future's س, written onto a verb in the present: وأسمع "and I hear", سأسمع "I will hear". */
const BEFORE_A_PRESENT_VERB = /^[وف]?س?(?=[أآيتن])/u;

/** How many letters two words share at their start, case ignored. */
function sharedStart(a: string, b: string): number {
  const x = [...a.toLocaleLowerCase()];
  const y = [...b.toLocaleLowerCase()];
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return i;
}
