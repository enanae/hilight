/**
 * Ways to read a word as two dictionary words, for the languages that write
 * compounds as one word: Norwegian, Danish, Swedish and German. Wiktionary
 * lacks most compounds (krigsakademiet, Modalkategorie) but has their parts.
 */
import { fallbackForms } from './fallback-forms';

const MIN_PART = 3;
/** How many of the word's base forms give a head (see compoundSplits). */
const MAX_BASES = 2;

/** The letters that may join the two parts: krig-s-akademi, orm-e-sjel, Frau-en-kirche. */
const LINKERS: Record<string, string[]> = {
  nb: ['s', 'e'],
  da: ['s', 'e'],
  sv: ['s', 'e'],
  de: ['es', 's', 'en', 'n', 'e'],
};

export interface CompoundSplit {
  /** The first part, as the dictionary writes it. */
  first: string;
  /** Forms of the second part to try, likeliest first. */
  heads: string[];
}

/** The part as the dictionary writes it: German nouns with a capital, the rest in lower case. */
function asWritten(language: string, part: string): string {
  return language === 'de' ? part.charAt(0).toLocaleUpperCase('de') + part.slice(1) : part;
}

/**
 * The ways to read `word` as a first part and a second part, both at least 3
 * letters, likeliest first. Splits at a linking letter come first (krig + s +
 * akademi), the one with the longer second part before the other, since the
 * second part is the compound's head and says more; then the splits without
 * one, again longer second part first. At a linking s the first part is tried
 * without it, then with it (pris + liste); at a linking e with it, then
 * without (jente + navn, then orm + sjel), since words in -e are common. The
 * second part carries the inflection, so its forms come from the word's base
 * forms (fallback-forms.ts: krigsakademiet → krigsakademi → akademi), then as
 * printed. Empty for other languages.
 */
export function compoundSplits(language: string, word: string): CompoundSplit[] {
  const linkers = LINKERS[language];
  if (!linkers) return [];
  const lower = word.toLocaleLowerCase();
  const bases = language === 'de' ? [] : fallbackForms(language, word).slice(0, MAX_BASES);
  const headsAt = (at: number): string[] => {
    const heads = [...bases.filter((base) => base.startsWith(lower.slice(0, at))).map((base) => base.slice(at)), lower.slice(at)];
    return [...new Set(heads)].filter((head) => head.length >= MIN_PART).map((head) => asWritten(language, head));
  };

  const linked: { first: string; at: number; linker: string }[] = [];
  for (let end = MIN_PART; end <= lower.length - MIN_PART; end++) {
    for (const linker of linkers) {
      if (lower.startsWith(linker, end) && end + linker.length <= lower.length - MIN_PART) {
        linked.push({ first: lower.slice(0, end), at: end + linker.length, linker });
      }
    }
  }
  linked.sort((a, b) => a.at - b.at);

  const splits: CompoundSplit[] = [];
  const seen = new Set<string>();
  const add = (first: string, at: number) => {
    const key = `${first}|${at}`;
    const heads = headsAt(at);
    if (first.length < MIN_PART || heads.length === 0 || seen.has(key)) return;
    seen.add(key);
    splits.push({ first: asWritten(language, first), heads });
  };
  for (const { first, at, linker } of linked) {
    const withLinker = lower.slice(0, at);
    if (linker === 'e') add(withLinker, at);
    add(first, at);
    add(withLinker, at);
  }
  for (let at = MIN_PART; at <= lower.length - MIN_PART; at++) add(lower.slice(0, at), at);
  return splits;
}
