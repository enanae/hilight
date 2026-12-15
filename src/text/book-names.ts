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

/** How a book prints its words: inside a sentence with a capital, at a sentence's start with a capital, in lower case. */
export interface CapitalCounts {
  /** Lower-case key: times printed with a capital inside a sentence. */
  mid: Map<string, number>;
  /** Lower-case key: times printed with a capital where a sentence, heading or quotation starts. */
  opening: Map<string, number>;
  /** Lower-case keys printed in lower case somewhere. */
  lower: Set<string>;
  /** Lower-case key: times printed with a capital inside a sentence with no capitalised word just before or after it. */
  alone: Map<string, number>;
}

const primary = (language: string) => language.toLowerCase().split('-')[0] ?? '';

export const emptyCapitals = (): CapitalCounts => ({ mid: new Map(), opening: new Map(), lower: new Set(), alone: new Map() });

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
  const key = printed.toLocaleLowerCase(primary(language));
  if (TITLE_CASE.test(printed)) {
    const map = opening ? counts.opening : counts.mid;
    map.set(key, (map.get(key) ?? 0) + 1);
    if (!opening && !besideCapital) counts.alone.set(key, (counts.alone.get(key) ?? 0) + 1);
  } else if (printed.charAt(0) !== printed.charAt(0).toUpperCase()) {
    counts.lower.add(key);
  }
}

/** The fewest times a name must come in the book, all told. */
const LEAST_USES = 2;

/**
 * The lower-case keys of the book's names, from its sections' counts. `ordinary` says whether a key is a word of the
 * language that is never a name (its common words; for German, also any word its lists know).
 */
export function namesOfBook(sections: readonly CapitalCounts[], ordinary: (key: string) => boolean): Set<string> {
  const lower = new Set<string>();
  for (const section of sections) for (const key of section.lower) lower.add(key);
  const mid = new Map<string, number>();
  const opening = new Map<string, number>();
  for (const section of sections) {
    for (const [key, n] of section.mid) mid.set(key, (mid.get(key) ?? 0) + n);
    for (const [key, n] of section.opening) opening.set(key, (opening.get(key) ?? 0) + n);
  }
  const alone = new Set<string>();
  for (const section of sections) for (const key of section.alone.keys()) alone.add(key);
  const names = new Set<string>();
  for (const [key, n] of mid) {
    // A word seen only inside a name of several words (Российской Федерации, Rio Grande do Sul) is a word of that
    // name, and its own page is still the help it needs ("Russian"): only a word that stands alone as a name is one.
    if (lower.has(key) || !alone.has(key) || n + (opening.get(key) ?? 0) < LEAST_USES || ordinary(key)) continue;
    names.add(key);
  }
  return names;
}

/** The open book's names, for one language. */
let kept: { language: string; names: ReadonlySet<string> } | null = null;

/** Keep the open book's names (null when no book is open, or it is still being read). */
export function setBookNames(language: string | null, names: ReadonlySet<string> | null): void {
  kept = language !== null && names !== null ? { language, names } : null;
}

/** Whether a word printed as `printed` is one of the open book's names. */
export function isBookName(language: string, printed: string | undefined): boolean {
  if (!kept || !printed || primary(kept.language) !== primary(language)) return false;
  const word = printed.trim();
  return TITLE_CASE.test(word) && kept.names.has(word.toLocaleLowerCase(primary(language)));
}
