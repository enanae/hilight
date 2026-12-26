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
  return helping.have.has(last) || helping.reflexiveBe.test(`${second} ${last}`) || (helping.be.test(last) && helping.afterBe.test(word));
}
