/**
 * Pronouns written onto the end of a verb, as Spanish and Italian do with an imperative, an infinitive or a gerund:
 * domínate (domina + te), dámelo (da + me + lo), decírselo, sentirsi (sentire + si), dimmelo, fermandosi. Wiktionary
 * has a page for many of these joined forms, not for all of them (Ane, 10 Dec 2026: domínate in "pero domínate,
 * Hagrid" fell back to the sentence translation). This file reads such a word as its verb and its pronouns, so that
 * the lookup can find the verb and say what the word is: "imperative of dominar combined with te", the wording
 * Wiktionary's own pages for joined forms use.
 *
 * Portuguese joins its pronouns with a hyphen (levantou-se, pegá-los), so the page already splits them off; see
 * PORTUGUESE_CLIPPED in fallback-forms.ts for the infinitive that loses its r.
 */

import { joinedPronounsOf } from '../languages/words';
import { verbFacts } from '../text/verbs';

export type JoinedVerbForm = 'imperative' | 'infinitive' | 'gerund';

export interface JoinedPronouns {
  /** The verb as it would be printed alone, to look up, most likely spelling first (domina; envía before envia). */
  verbs: string[];
  /** The pronouns joined to it, in the order printed (me, lo). */
  pronouns: string[];
  form: JoinedVerbForm;
  /** Whether the pronoun makes the verb reflexive, so that its reflexive dictionary form (dominarse, sedersi) may carry the meaning. */
  reflexive: boolean;
}

/** The fewest letters a Spanish or Italian verb keeps once its pronouns are taken off (da, di', fa). */
const MIN_VERB = 2;

const SPANISH_LAST = ['los', 'las', 'les', 'nos', 'lo', 'la', 'le', 'me', 'te', 'se', 'os'];
/** The pronouns that come before another one (se lo, me la, nos los). */
const SPANISH_FIRST = ['nos', 'me', 'te', 'se', 'os', 'le', 'les'];
/** The pronouns that make a Spanish imperative reflexive: te with tú (siéntate), nos with nosotros (sentémonos), os with vosotros (sentaos), se with usted. */
const SPANISH_REFLEXIVE = new Set(['te', 'se', 'nos', 'os']);

const ITALIAN_SINGLE = ['gli', 'mi', 'ti', 'si', 'ci', 'vi', 'lo', 'la', 'li', 'le', 'ne'];
/** A pronoun before lo, la, li, le or ne changes its vowel (me lo, glielo, se ne): written onto the verb as one. */
const ITALIAN_PAIRS = ['glie', 'me', 'te', 'se', 'ce', 've'].flatMap((first) => ['lo', 'la', 'li', 'le', 'ne'].map((second) => [first, second]));

const ACUTE: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const ACCENTED = /[áéíóú]/u;
/** í or ú beside a, e or o: an accent that splits two vowels, which a verb keeps whatever is joined to it (envía, actúa, reír). */
const OWN_ACCENT = /[íú][aeo]|[aeo][íú]/u;
const withoutAccent = (text: string) => text.replace(/[áéíóú]/gu, (vowel) => ACUTE[vowel] ?? vowel);
/**
 * How many syllables the vowels of a Spanish word make: two strong vowels side by side are two (trá-e), as is an
 * accented í or ú beside one (en-ví-a); other vowels side by side are one (fuer, cie).
 */
const syllables = (text: string) =>
  (text.match(/[aeiouáéíóúü]+/gu) ?? []).reduce((count, group) => count + Math.max(1, (group.match(/[aeoáéóíú]/gu) ?? []).length), 0);

/** Every way to read the end of the word as joined pronouns, the longest run first: dámelo is da + me + lo before dáme + lo. */
function spanishEndings(word: string): string[][] {
  const readings: string[][] = [];
  for (const last of SPANISH_LAST) {
    if (!word.endsWith(last)) continue;
    const before = word.slice(0, -last.length);
    for (const first of SPANISH_FIRST) if (before.endsWith(first)) readings.push([first, last]);
    readings.push([last]);
  }
  return readings.sort((a, b) => b.join('').length - a.join('').length);
}

/**
 * The Spanish verb a printed word is with its pronouns taken off, or null. The verb must look like one that takes
 * pronouns after it: an infinitive (levantar-se, decír-selo), a gerund (diciéndo-le) or an imperative, which shows
 * itself by the written accent that joining added (domína-te, acompáñen-me) or by being one syllable (da-me, haz-lo).
 * The accent joining added is taken off; one the verb has of its own is kept as a second spelling (envía-me).
 */
function spanishJoined(word: string): JoinedPronouns | null {
  for (const pronouns of spanishEndings(word)) {
    let stem = word.slice(0, -pronouns.join('').length);
    if ([...stem].length < MIN_VERB) continue;
    const first = pronouns[0]!;
    // Nosotros loses its s before nos (sentémo-nos: sentemos), vosotros its d before os (senta-os: sentad).
    if (first === 'nos' && stem.endsWith('mo')) stem += 's';
    else if (first === 'os' && /[aei]$/u.test(stem)) stem += 'd';
    const plain = withoutAccent(stem);
    // An accent on í or ú beside another vowel may be the verb's own (envía-me, actúa, reír-se), so the printed
    // spelling is looked up too: first for an infinitive in -ír, which always keeps it.
    const ownAccent = OWN_ACCENT.test(stem);
    const spellings = !ownAccent ? [plain] : /ír$/u.test(stem) ? [stem, plain] : [plain, stem];
    const verbs = [...new Set(spellings)];
    const single = pronouns.length === 1;
    if (/(?:ar|er|ir)$/u.test(plain)) return { verbs, pronouns, form: 'infinitive', reflexive: single && first === 'se' };
    if (/(?:ando|iendo|yendo)$/u.test(plain) && ACCENTED.test(stem)) return { verbs: [plain], pronouns, form: 'gerund', reflexive: single && first === 'se' };
    const accented = ACCENTED.test(stem);
    // One syllable takes one pronoun without an accent (dame, hazlo) and two with one (dámelo, díselo).
    const oneSyllable = syllables(stem) === 1 && accented === !single;
    const plural = (first === 'nos' && stem.endsWith('mos')) || (first === 'os' && stem.endsWith('d'));
    // An imperative of two syllables or more ends in a or e, or adds n for ustedes (domina, coma, acompañen): a
    // noun such as capítulo or película is not capitu + lo or pelícu + la.
    const endsAsImperative = /(?:[ae]|[ae]n)$/u.test(plain);
    if ((accented && syllables(stem) >= 2 && endsAsImperative) || oneSyllable || plural) {
      return { verbs, pronouns, form: 'imperative', reflexive: single && SPANISH_REFLEXIVE.has(first) };
    }
  }
  return null;
}

/** Every way to read the end of an Italian word as joined pronouns, the longest first (andarsene: se + ne before ne). */
function italianEndings(word: string): string[][] {
  const readings: string[][] = [];
  for (const pair of ITALIAN_PAIRS) if (word.endsWith(pair.join(''))) readings.push(pair);
  for (const single of ITALIAN_SINGLE) if (word.endsWith(single)) readings.push([single]);
  return readings.sort((a, b) => b.join('').length - a.join('').length);
}

/**
 * The Italian verb a printed word is with its pronouns taken off, or null: an infinitive that lost its last e
 * (sentir-si: sentire; por-lo: porre), a gerund (fermando-si) or an imperative (guarda-mi, prendi-lo, siedi-ti). A
 * one-syllable imperative doubles the pronoun's consonant (dimmi, fallo): its verb is printed with an apostrophe (di').
 */
function italianJoined(word: string): JoinedPronouns | null {
  for (const pronouns of italianEndings(word)) {
    const stem = word.slice(0, -pronouns.join('').length);
    if ([...stem].length < MIN_VERB) continue;
    const first = pronouns[0]!;
    // Si is reflexive with an infinitive or a gerund (sentirsi), ti with the tu imperative (alzati); mi, ci and vi
    // are as often "me", "there" and "you" (guardami, salirci).
    const reflexive = pronouns.length === 1 && first === 'si';
    const reflexiveImperative = pronouns.length === 1 && first === 'ti';
    if (/[aei]r$/u.test(stem)) return { verbs: [`${stem}e`], pronouns, form: 'infinitive', reflexive };
    if (/[oud]r$/u.test(stem)) return { verbs: [`${stem}re`], pronouns, form: 'infinitive', reflexive };
    if (/ndo$/u.test(stem)) return { verbs: [stem], pronouns, form: 'gerund', reflexive };
    // Di + mi is dimmi, fa + lo is fallo: a one-syllable imperative doubles the pronoun's first consonant.
    if (/^[dfs][aià]$/u.test(stem.slice(0, -1)) && stem.slice(-1) === first[0]) {
      const short = stem.slice(0, -1);
      return { verbs: [`${short}'`, short], pronouns, form: 'imperative', reflexive: reflexiveImperative };
    }
    // The tu imperative ends in a (guarda) or i (prendi, senti).
    if (/[ai]$/u.test(stem) && [...stem].length >= 3) return { verbs: [stem], pronouns, form: 'imperative', reflexive: reflexiveImperative };
  }
  return null;
}

/** The word read as a verb with pronouns joined to its end, or null when it does not look like one. */
export function joinedPronouns(language: string, word: string): JoinedPronouns | null {
  const lower = word.toLocaleLowerCase();
  if (language === 'es') return spanishJoined(lower);
  if (language === 'it') return italianJoined(lower);
  return null;
}

/** Whether the language writes pronouns onto the end of a verb with nothing between them (see joinedPronouns). */
const joinsPronouns = (language: string): boolean => joinedPronounsOf(language)?.withHyphen === false;

/** Whether a dictionary form is an infinitive of the language, plain or reflexive (text/verbs.ts), so a joined verb's dictionary form can be checked. */
export function isInfinitive(language: string, word: string): boolean {
  const facts = joinsPronouns(language) ? verbFacts(language) : null;
  return facts !== null && (facts.infinitive.test(word) || facts.reflexive?.verbOf(word) != null);
}

/** The reflexive dictionary form of an infinitive: dominar → dominarse, sedere → sedersi, porre → porsi. Null in other languages. */
export function reflexiveOf(language: string, infinitive: string): string | null {
  const reflexive = joinsPronouns(language) ? verbFacts(language)?.reflexive : undefined;
  return reflexive ? reflexive.name(infinitive) : null;
}

/**
 * What the word is, as Wiktionary's pages for joined forms say it: "imperative of dominar combined with te", "infinitive
 * of decir combined with se and lo". When the meaning comes from the reflexive dictionary form, its pronoun is part of
 * that form: "imperative of sedersi".
 */
export function joinedLine(joined: JoinedPronouns, lemma: string, reflexiveLemma: boolean): string {
  if (reflexiveLemma) return `${joined.form} of ${lemma}`;
  return `${joined.form} of ${lemma} combined with ${joined.pronouns.join(' and ')}`;
}
