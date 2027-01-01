/**
 * Participles after a helping verb, in the languages where many are written like a noun or an adjective: Italian "ha
 * seguito" is "followed", not the noun "sequel", and French "elle est sortie" is "went out", not "exit".
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { known, type HelpingVerbs } from '../languages/shape';

/**
 * "Si è formata una goccia" showed formata as "mature", "mi sono punto" punto as "point" (26 Dec 2026). Of the words
 * with a participle's ending, verbs are in Italian 393 of 418 after "to have" and 87 of 98 after a reflexive pronoun and
 * "to be" (UD PUD, ParlaMint and MarkIT), in French 687 of 731 and 64 of 67 (UD GSD dev and test, PUD); nearly all the
 * rest are adverbs and nouns that no verb's form is written like. After "to be" alone too many are adjectives, but not
 * the participles of verbs that make their past with it: 25 of 25 are verbs in Italian and 197 of 200 in French.
 */
const helpingVerbsOf = (language: string): HelpingVerbs | undefined => known(readingDescriptionOf(language)?.phrases?.participleAfterHelpingVerb);

/** Whether the word is a noun that stands after "to have" ("ha torto", "il a envie"). */
export function isNounAfterHave(last: string, lang: string, word: string | undefined): boolean {
  const helping = helpingVerbsOf(lang);
  return helping !== undefined && word !== undefined && helping.have.has(last) && helping.nouns.has(word);
}

/** Whether the words before (the last two) are a helping verb whose participle `word` can be. */
export function isParticipleAfterHelpingVerb(last: string, second: string | undefined, lang: string, word: string | undefined): boolean {
  const helping = helpingVerbsOf(lang);
  if (!helping || word === undefined || !helping.participle.test(word)) return false;
  const verb = second !== undefined && helping.adverbsBetween?.has(last) ? second : last;
  return helping.have.has(verb) || helping.reflexiveBe.test(`${second} ${last}`) || (helping.be.test(verb) && helping.afterBe.test(word));
}

/** What a participle after "to be" is: the adjective, or its verb where the dictionary has none; an adverb; or not told. */
export type AfterToBe = 'state' | 'adjective' | 'adverb' | undefined;

/** Spanish and Portuguese participles in every gender and number ("Las puertas son [pesadas]"); after "to have" they end in -o only. */
const REGULAR_PARTICIPLE = /[aií]d[oa]s?$/u;
/** Italian sei is also "six": "sei [detenuti]" are six prisoners, "sei [stanco]" you are tired. */
const isSix = (last: string, word: string): boolean => last === 'sei' && /[ie]$/u.test(word);

/**
 * Whether the word says how something is: "La porte est [fermée]", "Sono [occupato]" and "Está [ocupado]" showed "to close"
 * and "to occupy" (26 Dec 2026). After most forms of "to be" only at the end of the clause; where more follows, the
 * participle mostly says what was done ("est [fermée] par le vent").
 */
export function afterToBe(last: string, lang: string, word: string | undefined, after: string): AfterToBe {
  const helping = helpingVerbsOf(lang);
  const state = helping?.state;
  if (!state || word === undefined || state.butVerb?.test(word)) return undefined;
  if (state.always?.test(last)) return state.adverbs?.has(word) ? 'adverb' : 'state';
  if (state.anyAdjective) return state.be.test(last) && endsClause(after, state.followedBy) ? 'adjective' : undefined;
  const isParticiple = helping.participle.test(word) || REGULAR_PARTICIPLE.test(word);
  return state.be.test(last) && isParticiple && !isSix(last, word) && endsClause(after, state.followedBy) ? 'state' : undefined;
}

function endsClause(after: string, mayFollow: ReadonlySet<string>): boolean {
  const next = /^\s*([\p{L}\p{N}]+)/u.exec(after)?.[1];
  return next === undefined || mayFollow.has(next.toLowerCase());
}
