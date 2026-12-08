/**
 * Which entries a German word printed with a capital may be (first-page check, 8 Dec 2026). The app saves German
 * words in lower case (Haar is saved as haar), but Wiktionary's page names keep the capital, and the two are often
 * different words: Haar "hair" and haar, a form of haaren "to moult"; Bis "B-sharp" and bis "until".
 *
 * - A word printed in lower case is that word: haar.
 * - A word printed with a capital inside a sentence is a noun (German writes every noun so): Haar first, then haar
 *   when Haar has no entry.
 * - A word printed with a capital at the start of a sentence, a heading or a quotation may be either: "Bis es
 *   wieder hungrig wird" is bis "until", "Feuer brennt" is Feuer "fire". Both entries are looked up and their
 *   definitions put together (see bothCasings), so that the definition that fits the sentence's translation can be
 *   picked from all of them.
 *
 * Each way of asking is cached apart (see casingSource), so that a lower-case lookup made without the print, by
 * Practice or the word list, never answers for the capitalised word, and the other way round.
 */
import type { Definition, DictionaryEntry } from '../types';

export type Casing = 'lower' | 'capital' | 'either';

/** Characters that end what comes before a sentence: its end, a colon, opening quotation marks and brackets, dashes. */
const OPENS_AFTER = /[.!?…:;„“"«»‚‘(\[–—-]\s*$/u;

/** Whether a word after `before` (the text before it in its block) starts a sentence, a heading or a quotation. */
export function opensSentence(before: string): boolean {
  const text = before.replace(/\s+$/u, '');
  return text === '' || OPENS_AFTER.test(text);
}

/** How a German word printed as `printed` is looked up; null in other languages and without a capital in print. */
export function lookupCasing(language: string, word: string, printed: string | undefined, opening: boolean | undefined): { casing: Casing; capital: string } | null {
  if (language !== 'de' || !printed) return null;
  const [first = ''] = [...printed];
  if (first === first.toLocaleLowerCase('de')) return null;
  const [initial = '', ...rest] = [...word];
  const capital = initial.toLocaleUpperCase('de') + rest.join('');
  if (capital === word) return null;
  return { casing: opening === false ? 'capital' : 'either', capital };
}

/** The cache source a casing's answers are kept under: the lower-case lookup keeps the plain source. */
export function casingSource(source: string, casing: Casing | null): string {
  return casing === null || casing === 'lower' ? source : `${source}#${casing}`;
}

/** Whether an entry gives meanings of its own, not only lines that say what form of another word it is. */
const ownMeanings = (entry: DictionaryEntry) => entry.definitions.some((d) => !d.formOf);

/**
 * The entries of a word's lower-case and capitalised forms put together, for a word at the start of a sentence. The
 * one that comes first gives the word's dictionary form: the lower-case one when it has meanings of its own (bis
 * "until", es "it", bitte "please"), else the capitalised one, a noun or a form of one (Feuer "fire" before feuer, a
 * form of feuern; Vögel, plural of Vogel, before vögel, a form of vögeln): a sentence starts with a noun far more
 * often than with a verb's bare stem. The other entry's meanings and its dictionary form's follow, then its form
 * lines, without repeats, so that the meaning that fits the sentence can still be picked.
 */
export function bothCasings(lower: DictionaryEntry | null, capital: DictionaryEntry | null): DictionaryEntry | null {
  if (!lower || !capital) return lower ?? capital;
  const [first, second] = ownMeanings(lower) ? [lower, capital] : [capital, lower];
  const seen = new Set([...first.definitions, ...(first.lemmaDefinitions ?? [])].map((d) => d.text));
  const fresh = (d: Definition) => !seen.has(d.text) && (seen.add(d.text), true);
  // The other casing's lines are from other entries than the first's, whatever their place on its own page.
  const apart = Math.max(-1, ...first.definitions.map((d) => d.group ?? -1)) + 1;
  const regroup = (d: Definition): Definition => (d.group === undefined ? d : { ...d, group: d.group + apart });
  const meanings = [...second.definitions.filter((d) => !d.formOf), ...(second.lemma !== second.word ? (second.lemmaDefinitions ?? []).filter((d) => !d.formOf) : [])];
  const definitions = [...first.definitions, ...[...meanings.filter(fresh), ...second.definitions.filter((d) => d.formOf).filter(fresh)].map(regroup)];
  return { ...first, definitions };
}
