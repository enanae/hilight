/**
 * Pronouns written onto the end of a Spanish or Italian verb, for the word panel's row of parts (Ane, 18 Dec 2026):
 * dámelo is da "give" + -me "me, to me" + -lo "it, him"; dimmelo is di + -mme + -lo. Portuguese writes a hyphen before
 * each, and has portuguese-pronouns.ts.
 * The lookup already finds the verb (enclitics.ts); this names the pronouns. A split is shown only where the table of
 * forms says the part before the pronouns is a form of the verb the panel shows.
 */
import type { WordPart } from '../families/word-parts';
import { formTable, isFormOf } from '../forms/registry';
import { tableKey } from '../forms/table';
import { joinedPronounsOf } from '../languages/words';
import { primaryLanguage } from './word-key';

/**
 * Whether a verb form can carry pronouns after it: an infinitive or gerund; in Spanish an order, which shows it by a
 * written accent once they join (tíralo) or is one syllable (dame, dime, hazlo); in Italian an order the table does
 * not list together with them (guardami, but scusate is a form of its own).
 */
function takesPronouns(language: string, stem: string, listed: boolean): boolean {
  const bare = withoutAccents(stem);
  if (/(?:r|ndo)$/u.test(bare)) return true;
  // Syllables: each a, e, o is one (crea is cre-a), and an i or u is one only away from them.
  const syllables = (bare.match(/[aeo]/gu) ?? []).length + (bare.match(/(?<![aeo])[iu](?![aeo])/gu) ?? []).length;
  if (language === 'es') return stem !== bare || syllables === 1;
  return !listed;
}

/** Whether the table of forms lists the spelling itself, as it is (not read through its pronouns). */
function listedAsForm(language: string, spelling: string): boolean {
  const key = tableKey(language, spelling);
  return key !== null && key !== undefined && key !== '' && (formTable(language)?.candidates(key) ?? null) !== null;
}

/** The most pronouns one verb carries (dándoselas: se, las). */
const MOST = 2;
const SHORTEST_VERB = 2;

const withoutAccents = (word: string) => word.normalize('NFD').replace(/\u0301/gu, '').normalize('NFC');

/** Italian doubles a pronoun's first letter after a short imperative (dimmi, fallo, dammelo): written once in the list. */
const undoubled = (language: string, pronoun: string, before: string) => (language === 'it' && before.endsWith(pronoun[0]!) ? before.slice(0, -1) : before);

/**
 * The verb as printed and the pronouns after it, each with a hyphen and what it stands for; null where the word has
 * no pronouns on it, or where the part left is not a form of `verb` (the dictionary form the panel shows).
 */
export function romancePieces(language: string, printed: string, verb: string): WordPart[] | null {
  const code = primaryLanguage(language);
  const joined = joinedPronounsOf(code);
  if (!joined) return null;
  const { pronouns, infinitive } = joined;
  const lower = printed.toLocaleLowerCase(code);
  const lemma = verb.toLocaleLowerCase(code);
  // Only a verb takes pronouns (della is di + la, an article: no row), and only an infinitive, a gerund or an order
  // takes them: tirase, dejaste, investigados, scusate are verb forms, not tira + se or scusa + te (held-out check,
  // 18 Dec 2026).
  if (!infinitive.test(lemma)) return null;
  // Italian marks no stress, so a spelling the table lists as a verb form of its own is that form (scusate).
  const listed = code === 'it' && listedAsForm(code, printed);
  // Every pronoun is taken off before the rest is asked for: the table reads dame as da + me itself. An Italian
  // infinitive drops its last e before them (darglielo: dare).
  const split = (rest: string, depth: number): [string, (typeof pronouns)[number][]] | null => {
    const asVerb = (): [string, (typeof pronouns)[number][]] | null => (depth > 0 && takesPronouns(code, rest, listed) && [rest, withoutAccents(rest), ...(code === 'it' ? [`${rest}e`] : [])].some((form) => isFormOf(code, form, lemma)) ? [rest, []] : null);
    if (depth === MOST) return asVerb();
    for (const entry of pronouns) {
      const [pronoun] = entry;
      if (!rest.endsWith(pronoun)) continue;
      const before = rest.slice(0, -pronoun.length);
      // Spanish -os drops the d of the order it joins (sentad + os is sentaos): a d before it is a plural (investigados).
      if (code === 'es' && pronoun === 'os' && before.endsWith('d')) continue;
      for (const stem of new Set([before, undoubled(code, pronoun, before)])) {
        if (stem.length < SHORTEST_VERB) continue;
        const deeper = split(stem, depth + 1);
        if (deeper) return [deeper[0], [...deeper[1], entry]];
      }
    }
    return asVerb();
  };
  const found = split(lower, 0);
  if (!found || found[1].length === 0) return null;
  const [stem, pieces] = found;
  const doubled = lower.length - stem.length - pieces.reduce((sum, [pronoun]) => sum + pronoun.length, 0);
  const shownStem = printed.slice(0, stem.length);
  return [
    { text: shownStem, meaning: null },
    ...pieces.map(([pronoun, meaning], i) => ({ text: `-${i === 0 && doubled > 0 ? pronoun[0] : ''}${pronoun}`, meaning })),
  ];
}
