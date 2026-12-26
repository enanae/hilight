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

const NEVER = /(?!)/u;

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
  // Only after "to have": after "to be" the participle is an adjective too often ("está cansado").
  es: {
    have: new Set('he has ha hemos habéis han había habías habíamos habíais habían hubo hubieron habré habrás habrá habremos habrán haya hayas hayamos hayan hubiera hubieras hubiéramos hubieran hubiese hubiesen habría habrías habríamos habrían haber habiendo'.split(' ')),
    reflexiveBe: NEVER,
    be: NEVER,
    afterBe: NEVER,
    participle: /(?:[aií]d|ch|rt|st|lt|[ie]t)o$/u,
    nouns: new Set(),
  },
  pt: {
    have: new Set('tenho tens tem temos têm tinha tinhas tínhamos tinham teve tiveram terei terá teremos terão tenha tenhamos tenham tivesse tivessem tiver tiverem teria teriam ter tendo havia haviam'.split(' ')),
    reflexiveBe: NEVER,
    be: NEVER,
    afterBe: NEVER,
    participle: /(?:[aií]d|(?:fe|escr|d)it|vist|post|abert|cobert)o$/u,
    nouns: new Set('cuidado sentido resultado estado lado pedido significado passado marido partido conteúdo mercado gado soldado advogado'.split(' ')),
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

/** Italian verbs that make their past with "to be" and whose participle is an adjective of another meaning ("è [iniziato]", has begun: not "initiated"). */
const PASTS_WITH_BE = /^(?:(?:ri)?iniziat|cominciat|avvenut|accadut|success|cresciut|rimast|diventat|appars|scompars|esplos)[oaie]$/u;
const BE_FOR_A_STATE: Readonly<Record<string, RegExp>> = {
  it: /^(?:sono|sei|è|siamo|siete|ero|eri|era|eravamo|eravate|erano)$/u,
  fr: /^(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient)$/u,
  // "El libro es [aburrido]"; after estar it needs no end of the clause (degree-words.ts).
  es: /^(?:soy|eres|es|somos|sois|son|eras?|éramos|eran)$/u,
  pt: /^(?:sou|és|é|somos|são|eras?|éramos|eram)$/u,
};
/** Italian sei is also "six": "sei [detenuti]" are six prisoners, "sei [stanco]" you are tired. */
const isSix = (last: string, word: string): boolean => last === 'sei' && /[ie]$/u.test(word);
/** Spanish and Portuguese, in every gender and number ("Las puertas son [pesadas]"); after "to have" they end in -o only. */
const REGULAR_PARTICIPLE = /[aií]d[oa]s?$/u;
/** What may follow a word that says how something is: the end of the clause, "and", "today", but no "by" or "in". */
const AFTER_A_STATE = /^\s*(?:$|[\p{P}]|(?:e|y|pero|mas|hoy|hoje|ma|o|oggi|ora|adesso|perché|et|mais|ou|aujourd|maintenant|parce)(?![\p{L}\p{M}]))/iu;

/**
 * Whether a participle says how something is: "La porte est [fermée]", "Sono [occupato]" showed "to
 * close" and "to occupy" (26 Dec 2026). Not where more follows, which mostly says what was done: "est [fermée] par le
 * vent".
 */
export function isStateAfterToBe(last: string, lang: string, word: string | undefined, after: string): boolean {
  const language = primaryLanguage(lang);
  const helping = HELPING_VERBS[language];
  if (!helping || word === undefined || !BE_FOR_A_STATE[language]?.test(last)) return false;
  return (helping.participle.test(word) || REGULAR_PARTICIPLE.test(word)) && !isSix(last, word) && !PASTS_WITH_BE.test(word) && AFTER_A_STATE.test(after);
}
