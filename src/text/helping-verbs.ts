/**
 * Participles after a helping verb, in the languages where many are written like a noun or an adjective: Italian "ha
 * seguito" is "followed", not the noun "sequel", and French "elle est sortie" is "went out", not "exit".
 */
import { primaryLanguage } from './word-key';

/** The helping verbs whose next word is a participle, and how a participle ends. */
interface HelpingVerbs {
  /** The forms of "to have", and Italian "been" ("è stata schiacciata"). */
  have: ReadonlySet<string>;
  /** A reflexive pronoun and its form of "to be" ("si è", "s'est"). Not "ci sono", "there are", or "nous sommes", "we are". */
  reflexiveBe: RegExp;
  /** The forms of "to be". */
  be: RegExp;
  /** The participles of verbs that make their past with "to be" ("è entrata", she went in). */
  afterBe: RegExp;
  participle: RegExp;
  /**
   * Words written like a participle that are none there: nouns after "to have" ("ha torto", is wrong; "il a envie",
   * would like), and the end of "Stati Uniti", whose Stati is also "been".
   */
  nouns: ReadonlySet<string>;
}

/**
 * "Si è formata una goccia" showed formata as "mature", "mi sono punto" punto as "point" (26 Dec 2026). Of the words
 * with a participle's ending, verbs are in Italian 393 of 418 after "to have" and 87 of 98 after a reflexive pronoun and
 * "to be" (UD PUD, ParlaMint and MarkIT), in French 687 of 731 and 64 of 67 (UD GSD dev and test, PUD); nearly all the
 * rest are adverbs and nouns that no verb's form is written like. After "to be" alone too many are adjectives, but not
 * the participles of verbs that make their past with it: 25 of 25 are verbs in Italian and 197 of 200 in French.
 */
const HELPING_VERBS: Readonly<Record<string, HelpingVerbs>> = {
  it: {
    have: new Set('ho hai ha abbiamo avete hanno avevo avevi aveva avevamo avevate avevano ebbe ebbero avrò avrà avranno abbia abbiano avessi avesse avessero avrei avresti avrebbe avrebbero avendo stato stata stati state'.split(' ')),
    reflexiveBe: /^(?:(?:mi|ti|si) (?:sono|sei|è|ero|eri|era|erano|sarà|saranno|sia|siano|fosse|fossero|sarei|sarebbe|sarebbero)|ci (?:siamo|eravamo)|vi (?:siete|eravate))$/u,
    be: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano|sarà|saranno|sia|siano|fosse|fossero|sarebbe|sarebbero|essere)$/u,
    afterBe: /^(?:(?:ri)?(?:andat|entrat|uscit|venut|partit|salit|sces|cadut|nat)|arrivat|tornat|stat)[oaie]$/u,
    participle: /[ts][oaie]$/u,
    nouns: new Set(['torto', 'costi', 'uniti']),
  },
  fr: {
    have: new Set('ai as a avons avez ont avais avait avions aviez avaient eut eurent aurai aura auront aie ait aient aurais aurait auraient ayant'.split(' ')),
    reflexiveBe: /^[mts]e? (?:suis|es|est|sont|étais|était|étaient|fut|furent|sera|seront|soit|soient|serait|seraient)$/u,
    be: /^(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|fut|furent|sera|seront|soit|soient|serait|seraient|être)$/u,
    afterBe: /^(?:allé|(?:r)?entré|(?:res)?sorti|(?:re|de|par)?venu|(?:re)?parti|arrivé|(?:re)?monté|(?:re)?descendu|(?:re)?tombé|né)e?s?$/u,
    participle: /(?:[éiu]e?s?|(?:[aiuo]i?|r|in)te?s?|[iuo]s(?:es?)?)$/u,
    nouns: new Set(['envie']),
  },
};

/** Whether the word is a noun that stands after "to have" ("ha torto", "il a envie"). */
export function isNounAfterHave(last: string, lang: string, word: string | undefined): boolean {
  const helping = HELPING_VERBS[primaryLanguage(lang)];
  return helping !== undefined && word !== undefined && helping.have.has(last) && helping.nouns.has(word);
}

/** Whether the words before (the last two) are a helping verb whose participle `word` can be. */
export function isParticipleAfterHelpingVerb(last: string, second: string | undefined, lang: string, word: string | undefined): boolean {
  const helping = HELPING_VERBS[primaryLanguage(lang)];
  if (!helping || word === undefined || !helping.participle.test(word)) return false;
  return helping.have.has(last) || helping.reflexiveBe.test(`${second} ${last}`) || (helping.be.test(last) && helping.afterBe.test(word));
}
