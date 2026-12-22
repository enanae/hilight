/**
 * Pronouns written onto the end of a Spanish, Italian or Portuguese verb, for the word panel's row of parts (Ane, 18
 * Dec 2026): dámelo is da "give" + -me "me, to me" + -lo "it, him"; dimmelo is di + -mme + -lo; dá-lo is dá + -lo.
 * The lookup already finds the verb (enclitics.ts); this names the pronouns. A split is shown only where the table of
 * forms says the part before the pronouns is a form of the verb the panel shows.
 */
import type { WordPart } from '../families/word-parts';
import { lookUpForms, formTable } from '../forms/registry';
import { tableKey } from '../forms/table';
import { primaryLanguage } from './word-key';

/** Each language's pronouns that join a verb, longest first, with what they stand for. */
const PRONOUNS: Readonly<Record<string, readonly [pronoun: string, meaning: string][]>> = {
  es: [
    ['nos', 'us, to us'],
    ['les', 'them, to them'],
    ['las', 'them'],
    ['los', 'them'],
    ['os', 'you all, to you all'],
    ['le', 'him, her, to him, to her'],
    ['la', 'it, her'],
    ['lo', 'it, him'],
    ['me', 'me, to me'],
    ['te', 'you, to you'],
    ['se', 'himself, herself, themselves'],
  ],
  it: [
    ['glielo', 'it to him, it to her'],
    ['gliela', 'it to him, it to her'],
    ['glieli', 'them to him, them to her'],
    ['gliele', 'them to him, them to her'],
    ['gliene', 'some to him, some to her'],
    ['gli', 'to him, to them'],
    ['mi', 'me, to me'],
    ['ti', 'you, to you'],
    ['ci', 'us, to us; there'],
    ['vi', 'you all, to you all'],
    ['si', 'himself, herself, themselves'],
    ['lo', 'it, him'],
    ['la', 'it, her'],
    ['li', 'them (men)'],
    ['le', 'them (women), to her'],
    ['ne', 'of it, some'],
    // Before lo, la, li, le, ne: mi, ti, ci, vi, si are written me, te, ce, ve, se (dimmelo, portatecelo).
    ['me', 'me, to me'],
    ['te', 'you, to you'],
    ['ce', 'us, to us; there'],
    ['ve', 'you all, to you all'],
    ['se', 'himself, herself, themselves'],
  ],
  pt: [
    ['lhes', 'to them'],
    ['lhe', 'to him, to her, to you'],
    ['nos', 'us, to us'],
    ['vos', 'you all, to you all'],
    ['los', 'them'],
    ['las', 'them'],
    ['nas', 'them'],
    ['me', 'me, to me'],
    ['te', 'you, to you'],
    ['se', 'himself, herself, themselves'],
    ['lo', 'it, him'],
    ['la', 'it, her'],
    ['no', 'it, him'],
    ['na', 'it, her'],
    ['os', 'them'],
    ['as', 'them'],
    ['o', 'it, him'],
    ['a', 'it, her'],
  ],
};

/** A dictionary form that is a verb: an infinitive. */
const VERB_ENDING: Readonly<Record<string, RegExp>> = { es: /(?:ar|er|ir|ír)$/u, pt: /(?:ar|er|ir|ôr|or)$/u, it: /(?:are|ere|ire|rre)$/u };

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

/** Whether the table of forms gives `verb` as a dictionary form of `form`. */
function formOf(language: string, form: string, verb: string): boolean {
  if (form === verb) return true;
  const table = formTable(language);
  const answer = table && lookUpForms(table, language, form);
  return answer !== null && answer !== undefined && (answer.candidates.includes(verb) || answer.self === verb);
}

/**
 * The verb as printed and the pronouns after it, each with a hyphen and what it stands for; null where the word has
 * no pronouns on it, or where the part left is not a form of `verb` (the dictionary form the panel shows).
 */
export function romancePieces(language: string, printed: string, verb: string): WordPart[] | null {
  const code = primaryLanguage(language);
  const pronouns = PRONOUNS[code];
  if (!pronouns) return null;
  const lower = printed.toLocaleLowerCase(code);
  const lemma = verb.toLocaleLowerCase(code);
  // Only a verb takes pronouns (della is di + la, an article: no row), and only an infinitive, a gerund or an order
  // takes them: tirase, dejaste, investigados, scusate are verb forms, not tira + se or scusa + te (held-out check,
  // 18 Dec 2026).
  if (!VERB_ENDING[code]?.test(lemma)) return null;
  // Italian marks no stress, so a spelling the table lists as a verb form of its own is that form (scusate).
  const listed = code === 'it' && listedAsForm(code, printed);
  if (code === 'pt') {
    // Portuguese writes them with a hyphen: dá-lo, deixe-me, dir-lhe-ei (a future around its pronoun) is left out.
    const [head, ...rest] = lower.split('-');
    if (!head || rest.length === 0 || rest.length > MOST) return null;
    const found = rest.map((piece) => pronouns.find(([pronoun]) => pronoun === piece));
    if (found.some((piece) => !piece)) return null;
    // Before -lo, -la an r, s or z falls away: dá-lo is dar, fá-lo is faz.
    const verbs = [head, withoutAccents(head), `${withoutAccents(head)}r`, `${head}r`];
    if (!verbs.some((form) => formOf(code, form, lemma))) return null;
    return [{ text: head, meaning: null }, ...found.map((piece) => ({ text: `-${piece![0]}`, meaning: piece![1] }))];
  }
  // Every pronoun is taken off before the rest is asked for: the table reads dame as da + me itself. An Italian
  // infinitive drops its last e before them (darglielo: dare).
  const split = (rest: string, depth: number): [string, (typeof pronouns)[number][]] | null => {
    const asVerb = (): [string, (typeof pronouns)[number][]] | null => (depth > 0 && takesPronouns(code, rest, listed) && [rest, withoutAccents(rest), ...(code === 'it' ? [`${rest}e`] : [])].some((form) => formOf(code, form, lemma)) ? [rest, []] : null);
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
