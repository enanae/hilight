/**
 * Names a book shows to be names, in languages written with capital letters (root-cause round 9, 14 Dec 2026).
 *
 * On new text in every language, names were the cause seen most often: Anna showed "a coin", Baba "drool", Кати
 * "to roll", Zama "an alloy of zinc", and a German name with no entry got a "definition" cut out of the sentence's
 * translation ("Thuli has short"). A name at the start of a sentence was looked up in lower case only, as an ordinary
 * word, and nothing told a name used all through the book from a word.
 *
 * The whole book tells. A word the book prints with a capital inside a sentence, at least once with no other
 * capitalised word beside it, never in lower case, and at least twice in all is a name, unless it is one of the language's common words (I, Monsieur). German writes every noun
 * with a capital, so there a word is a name only when the language's word lists do not know it either.
 *
 * The read of the book (vocab/book-scan.ts) counts the capitals (countWord), the app works out the names once the
 * read is done (namesOfBook) and keeps them here (setBookNames). A name is then looked up by its capitalised page
 * alone (casing.ts), and the sentence's translation never stands in for its definition.
 */
import { primaryLanguage } from './word-key';
import { capitalisesNouns } from '../languages/writing';

/** How a book prints its words: inside a sentence with a capital, at a sentence's start with a capital, in lower case. */
export interface CapitalCounts {
  /** Lower-case key: times printed with a capital inside a sentence. */
  mid: Map<string, number>;
  /** Lower-case key: times printed with a capital where a sentence, heading or quotation starts. */
  opening: Map<string, number>;
  /** Lower-case key: times printed in lower case. */
  lower: Map<string, number>;
  /** Lower-case key: times printed with a capital inside a sentence with no capitalised word just before or after it. */
  alone: Map<string, number>;
}

export const emptyCapitals = (): CapitalCounts => ({ mid: new Map(), opening: new Map(), lower: new Map(), alone: new Map() });

const countOne = (counts: Map<string, number>, key: string): void => void counts.set(key, (counts.get(key) ?? 0) + 1);

/** A word written like a name: a capital, then at least one small letter (not ALL CAPS, which headings use). */
const TITLE_CASE = /^\p{Lu}[\p{Ll}\p{M}'’-]*\p{Ll}[\p{Ll}\p{M}'’-]*$/u;

/** Whether the word's first letter has a lower-case form other than itself: the script has capitals. */
function cased(word: string): boolean {
  const first = word.charAt(0);
  return first.toLowerCase() !== first.toUpperCase();
}

/** Whether a word is printed with a capital letter first. */
export function capitalised(printed: string): boolean {
  const first = printed.charAt(0);
  return first !== first.toLowerCase() && first === first.toUpperCase();
}

/**
 * Count one word of the book, printed as `printed`, under its lower-case key: where it starts a sentence or not, and
 * whether a capitalised word stands just before or after it (`besideCapital`), as in a name of several words.
 */
export function countWord(counts: CapitalCounts, language: string, printed: string, opening: boolean, besideCapital = false): void {
  if (!cased(printed)) return;
  const key = printed.toLocaleLowerCase(primaryLanguage(language));
  if (TITLE_CASE.test(printed)) {
    countOne(opening ? counts.opening : counts.mid, key);
    if (!opening && !besideCapital) countOne(counts.alone, key);
  } else if (printed.charAt(0) !== printed.charAt(0).toUpperCase()) {
    countOne(counts.lower, key);
  }
}

/** Whether the book prints the word (its lower-case key) only with a capital inside sentences, as part of a name. */
export function printedOnlyAsName({ mid, opening, lower }: CapitalCounts, language: string, key: string): boolean {
  return mid.has(key) && !opening.has(key) && !lower.has(key) && !capitalisesNouns(language);
}

/** The fewest times a name must come in the book, all told. */
const LEAST_USES = 2;

/**
 * The lower-case keys of the book's names, from how it prints its words. `ordinary` says whether a key is a word of the
 * language that is never a name (its common words; for German, also any word its lists know).
 */
export function namesOfBook({ mid, opening, lower, alone }: CapitalCounts, ordinary: (key: string) => boolean): Set<string> {
  const names = new Set<string>();
  for (const [key, n] of mid) {
    // A word seen only inside a name of several words (Российской Федерации, Rio Grande do Sul) is a word of that
    // name, and its own page is still the help it needs ("Russian"): only a word that stands alone as a name is one.
    if (lower.has(key) || !alone.has(key) || n + (opening.get(key) ?? 0) < LEAST_USES || ordinary(key)) continue;
    names.add(key);
  }
  return names;
}

/**
 * The lower-case keys the book prints inside sentences at least as often with a capital as without: Rosa in "la señora
 * Rosa", though the book has "una rosa" too, but not El, which has a capital there only now and then ("El Escorial").
 * Never one of the words `ordinary` tells, and none in German, where every noun has a capital. Where a sentence starts
 * with such a word, it is most likely the name.
 */
export function mostlyNames({ mid, lower }: CapitalCounts, language: string, ordinary: (key: string) => boolean): Set<string> {
  if (capitalisesNouns(language)) return new Set();
  return new Set([...mid.keys()].filter((key) => mid.get(key)! >= (lower.get(key) ?? 0) && !ordinary(key)));
}

/** The lower-case keys the book prints both ways inside sentences: Rosa, a name, and rosa, a word. */
export const printedBothWays = ({ mid, lower }: CapitalCounts): Set<string> => new Set([...mid.keys()].filter((key) => lower.has(key)));

/** What the open book's capitals tell, for one language: its names (namesOfBook), the words of mostlyNames, and those of printedBothWays. */
interface KeptNames {
  names: ReadonlySet<string>;
  mostly: ReadonlySet<string>;
  bothWays: ReadonlySet<string>;
}
let kept: ({ language: string } & KeptNames) | null = null;

/** Keep the open book's names (null when no book is open, or it is still being read). */
export function setBookNames(language: string | null, found: KeptNames | null): void {
  kept = language !== null && found !== null ? { language, ...found } : null;
}

function isKept(which: keyof KeptNames, language: string, printed: string | undefined): boolean {
  if (!kept || !printed || primaryLanguage(kept.language) !== primaryLanguage(language)) return false;
  const word = printed.trim();
  return TITLE_CASE.test(word) && kept[which].has(word.toLocaleLowerCase(primaryLanguage(language)));
}

/** Whether a word printed as `printed` is one of the open book's names: the book never prints it in lower case. */
export const isBookName = (language: string, printed: string | undefined): boolean => isKept('names', language, printed);

/** Whether a word printed as `printed` is more likely a name than a word in the open book (mostlyNames). */
export const isMostlyName = (language: string, printed: string): boolean => isKept('mostly', language, printed);

/** Whether the open book prints the capitalised word `printed` in lower case too. */
export const alsoInLowerCase = (language: string, printed: string): boolean => isKept('bothWays', language, printed);
