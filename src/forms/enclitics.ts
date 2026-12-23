/**
 * Pronouns written onto the end of a verb: Spanish "devolviéndosela" is devolviendo + se + la, "dígaselo" diga + se +
 * lo, "entregárselo" entregar + se + lo. The table of forms (from Wiktionary) lists a verb with one such pronoun, but
 * hardly ever with two, so these were words of their own: no table on the Forms tab, and a level apart from the verb's
 * (Ane, 12 Dec 2026, "devolviéndosela"). A spelling the table does not know is read as the verb form left once its
 * pronouns are taken off, with the accent they added taken off too.
 */
import { primaryLanguage } from '../text/word-key';

/** The pronouns that join a verb, by language, longest first (so that "nos" is not read as n + os). */
const ENCLITICS: Readonly<Record<string, readonly string[]>> = {
  es: ['nos', 'les', 'las', 'los', 'os', 'le', 'la', 'lo', 'me', 'te', 'se'],
};

/** The most pronouns one verb carries ("dándoselas": se, las). */
const MOST_PRONOUNS = 2;
/** The fewest letters a verb form keeps once they are taken off ("da" of dámelo). */
const SHORTEST_VERB = 2;

/** A verb form that takes pronouns after it: an infinitive, a gerund, or an imperative, written with an accent once they join it. */
const TAKES_PRONOUNS = /(?:r|ndo)$|[áéíóú]/u;
const isVerb = (word: string) => /(?:ar|er|ir|ír)$/u.test(word);
const withoutAccents = (word: string) => word.normalize('NFD').replace(/[́]/gu, '').normalize('NFC');

/**
 * The dictionary forms of the verb a spelling is with its pronouns taken off, as the table gives them, or null when
 * it is none. `candidatesOf` is the table's answer for a spelling (null: not in it).
 */
export function verbUnderPronouns(language: string, spelling: string, candidatesOf: (key: string) => string[] | null): string[] | null {
  const pronouns = ENCLITICS[primaryLanguage(language)];
  if (!pronouns) return null;
  const strip = (rest: string, depth: number): string[] | null => {
    if (depth === MOST_PRONOUNS) return null;
    for (const pronoun of pronouns) {
      if (!rest.endsWith(pronoun) || rest.length - pronoun.length < SHORTEST_VERB) continue;
      const stem = rest.slice(0, -pronoun.length);
      if (TAKES_PRONOUNS.test(stem)) {
        for (const form of new Set([stem, withoutAccents(stem)])) {
          const found = candidatesOf(form);
          // An infinitive is a dictionary form itself: the table lists it with no other.
          const verbs = (found?.length === 0 ? [form] : (found ?? [])).filter(isVerb);
          if (verbs.length > 0) return verbs;
        }
      }
      const deeper = strip(stem, depth + 1);
      if (deeper) return deeper;
    }
    return null;
  };
  return strip(spelling, 0);
}
