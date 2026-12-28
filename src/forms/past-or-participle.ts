/**
 * Whether a word that can be a past tense and a past participle alike is the participle where it stands: Norwegian
 * åpnet is "opened" in "hun åpnet døra" and "(has) opened" in "hun har åpnet døra", Dutch veranderde "changed" or "the
 * changed (plan)". The form tables list both, the past first, so the panel said "did" for each of them (28 Dec 2026).
 *
 * It is the participle after "have", "be" or "become" in the same part of the sentence, right before one of them where
 * the verb stands last ("die hij verloren heeft"), and between an article or a preposition and another word ("een
 * veranderde wereld"). English keeps its words in one order, and has a rule of its own below.
 */
import { grammarLists } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';
import { verbFacts } from '../text/verbs';
import { isFormOf } from './registry';

const WORD = /[\p{L}\p{M}]+/gu;
/** Danish, Norwegian and Swedish "who", also in the lists as "as": "Agüero, som [brugte] sin højre fod". */
const WHO = 'som';
const lastPart = (before: string): string => before.split(/[,;:.!?()«»“”"–—]/u).at(-1)!;

/** `before`, `after`: the text around the word in its sentence. */
export function isParticipleHere(language: string, before: string, after: string): boolean {
  if (primaryLanguage(language) === 'en') return isEnglishParticiple(before, after);
  if (primaryLanguage(language) === 'hi') return isBeforeHindiGo(after);
  const facts = verbFacts(language);
  if (!facts?.verbSecond) return false;
  const lists = grammarLists(language);
  const helps = (word: string | undefined) => word !== undefined && facts.auxiliaries.some((verb) => isFormOf(language, word, verb));
  const isSubject = (word: string | undefined) => word !== undefined && lists.has('subject', word);
  const earlier = lastPart(before).toLowerCase().match(WORD) ?? [];
  const last = earlier.at(-1);
  const [, next, rest] = /^\s+([\p{L}\p{M}]+)(.*)/su.exec(after.toLowerCase()) ?? [];
  // Dutch zijn is "his" before another word: "de aanvaller [gebruikte] zijn eerste kans".
  const isHis = next !== undefined && lists.has('personal', next) && /^\s+\p{L}/u.test(rest!);
  if (facts.verbLast && helps(next) && !isHis) return true;
  // Its own subject stands beside it: "da [ville] han", "at han [ønsket]", but "har han [ønsket]".
  if (isSubject(next) || (isSubject(last) && !helps(earlier.at(-2)))) return false;
  // Not "his": "Sein Sohn [erbaute] das Schloss", "van zijn materiaal". Right before it, zijn is "are".
  if (helps(last) || earlier.some((word) => helps(word) && !lists.has('personal', word))) return true;
  // A number between them is a year: "i 1999 [behandlet] retten".
  return next !== undefined && last !== undefined && last !== WHO && /\p{L}\s+$/u.test(before) && (lists.has('articles', last) || lists.has('prepositions', last));
}

const HELPER = /^(?:have|has|had|having|am|is|are|was|were|be|been|being|get|gets|got|getting)(?:n['’]t)?$|['’](?:s|ve|re|m|d)$/u;
/** Words that stand between the helper and the participle: "has never [opened]". */
const BETWEEN = /^(?:not|never|also|just|already|always|ever|still|only|all|both|even|now|then|so|well|often|once|more|most|much|long|since|soon|first|newly|yet|rather|quite|too|very|almost|about|been|being|\p{L}+ly)$/u;
/** Words a past tense never follows, as its subject would stand between: "the [adopted] country", "if [asked]". */
const NO_SUBJECT = /^(?:the|an?|my|your|his|her|its|our|their|no|every|of|in|for|on|with|at|from|by|about|into|between|under|against|during|without|within|upon|among|across|near|behind|beyond|as|than|if|when|once|unless|while|until|though|although|see)$/u;

/** English has one order of words, so the word is the participle where the helper is right before it, or no subject can be. */
function isEnglishParticiple(before: string, after: string): boolean {
  // "text-[based] ads", "[Opened] in 1990, the bridge …", "a plan [rejected] by all".
  if (/[-‑]$|^\s*$|[.!?]["”’)]*\s+$/u.test(before) || /^\s+by\b/u.test(after)) return true;
  const words: string[] = lastPart(before).toLowerCase().match(/[\p{L}\d'’]+/gu) ?? [];
  if (NO_SUBJECT.test(words.at(-1) ?? '')) return true;
  const [nearest = '', earlier = ''] = words.filter((word) => !BETWEEN.test(word)).reverse();
  const isQuestion = grammarLists('en').has('subject', nearest);
  return HELPER.test(isQuestion ? earlier : nearest);
}

/** Hindi says "was done" with जाना, "to go", after the verb: "दो लोग [मारे] गए", two people were killed. */
const isBeforeHindiGo = (after: string): boolean => isFormOf('hi', /^\s+([\p{L}\p{M}]+)/u.exec(after)?.[1] ?? '', 'जाना');

const NAMED_PARTICIPLE = /^(?:past participle|supine)\b/u;
/** The endings a participle takes before a noun: verkaufte(n), veranderde, valgte. */
const AGREES = /^e[mnrs]?$/u;

/** Whether the word can be its verb's past participle, by the names of the forms in the verb's tables, an ending before a noun included. In Hindi one form is always both,
 * but चला गया is "went away". */
export function canBeParticiple(language: string, forms: readonly { form: string; label: string }[], word: string): boolean {
  if (primaryLanguage(language) === 'hi') return !word.startsWith('चल');
  return forms.some(({ form, label }) => {
    if (!NAMED_PARTICIPLE.test(label)) return false;
    // Danish demonstreret is demonstrerede before a noun with "the".
    return word === form || (word.startsWith(form) && AGREES.test(word.slice(form.length))) || (form.endsWith('et') && word === `${form.slice(0, -1)}de`);
  });
}
