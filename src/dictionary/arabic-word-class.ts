/**
 * What the spelling of an unvowelled Arabic word says about its kind. A word with the article ال is never a verb:
 * الطلب is "the request", though the page of طلب starts with the verb "to look for". A word with a verb's beginning or
 * ending that its dictionary form lacks is one: تضع "she puts" and وضعت "she put", of وضع, which is also the noun
 * "situation". Counted in modern text (23 Dec 2026): the verb came first for 1 in 3 words printed with the article
 * whose page has both.
 */
import { shortVowelsLeftOut } from '../languages/writing';
import type { Definition } from '../types';
import { ARABIC_MARKS } from '../text/word-key';

export type ArabicClass = 'verb' | 'noun';

/** The article, alone or after و ف ب ك; with ل before it, it is written لل. */
const ARTICLE = /^[وف]?(?:[بك]?ال|لل)/u;
/** The beginning of a verb in the present, after و, ف, the future's س or ل "to, so that". أ is left out: many plurals begin with it (أعمال). */
const PRESENT = /^[وف]?[سل]?([يتن])/u;
/** What stands before the present's own letter. تتعامل is a verb, ت before تعامل, which begins with ت itself. */
const BEFORE_PRESENT = /^[وف]?[سل]?(?=[يتن])/u;
/** The ending of a verb in the past: "she", "I" or "you" (وضعت), "they" (وضعوا). The plural ـات is a noun's. */
const PAST = /(?:[^ا]ت|وا)$/u;

/** The alif of a command (احجز "book!", of حجز "to book; booking"), after و or ف. */
const COMMAND = /^[وف]?ا/u;

/** The أ of "I" in the present (أشرح "I explain"), after و, ف or the future's س. */
const I_DO = /^[وف]?س?أ/u;
/** Plurals that begin with أ too: أشهر is "months", not "I make famous". */
const PLURALS_IN_ALIF = new Set(['أشهر', 'أنفس', 'أعين', 'أسهم', 'أبحر', 'أسطر', 'أنهر', 'أحرف', 'أوجه', 'أرجل', 'أذرع', 'أضلع', 'ألسن', 'أنجم', 'أفرع', 'أشرع', 'أسقف', 'أحصن', 'أبرج', 'أرؤس']);
/** The pronoun ـني "me", which is only ever written onto a verb: خبرني is "tell me", of خبر, which is also "news". */
const WITH_ME = /ت?ني$/u;

/** Whether the word is a verb said of "I": أشرح of شرح, أضع of وضع, أدور of دار. */
function isOfI(word: string, dictionaryForm: string): boolean {
  if (!I_DO.test(word) || PLURALS_IN_ALIF.has(word.replace(/^[وف]/u, ''))) return false;
  const root = word.replace(I_DO, '');
  return [root, `و${root}`, root.replace(/^(.)[وي](.)$/u, '$1ا$2')].includes(dictionaryForm);
}

/** The spelling without its marks, then without the article, or without the alif of a written tanween (شعورًا is شعور). */
export function arabicBareSpellings(word: string): string[] {
  const bare = word.normalize('NFC').replace(ARABIC_MARKS, '');
  const shorter = ARTICLE.test(bare) ? bare.replace(ARTICLE, '') : bare.replace(/ا$/u, '');
  return [bare, shorter];
}

/** The kind of word the spelling of `word` shows, `dictionaryForm` being the word its definitions are of; null when it shows none. */
export function arabicClassBySpelling(word: string, dictionaryForm: string): ArabicClass | null {
  if (word === dictionaryForm) return null;
  if (ARTICLE.test(word) && !/^ال/u.test(dictionaryForm)) return 'noun';
  const beginning = PRESENT.exec(word)?.[1];
  if (beginning !== undefined && word.replace(BEFORE_PRESENT, '').startsWith(beginning + dictionaryForm)) return 'verb';
  if (beginning !== undefined && !dictionaryForm.startsWith(beginning) && !dictionaryForm.startsWith(word.slice(0, 2))) return 'verb';
  if (isOfI(word, dictionaryForm)) return 'verb';
  if (WITH_ME.test(word) && word.replace(WITH_ME, '') === dictionaryForm) return 'verb';
  if (COMMAND.test(word) && word.replace(COMMAND, '') === dictionaryForm) return 'verb';
  if (PAST.test(word) && !PAST.test(dictionaryForm) && !dictionaryForm.endsWith('ة')) return 'verb';
  return null;
}

const isVerb = (definition: Definition) => /^verb$/iu.test(definition.partOfSpeech.trim());

/** Whether the definition is of the kind of word; every one is when none is known. */
export const isOfClass = (definition: Definition, kind: ArabicClass | null): boolean => kind === null || isVerb(definition) === (kind === 'verb');

/** A line that only says what the noun or adjective is made from ("verbal noun of تَحَدَّثَ (form V)"): the verb's own meaning tells more. */
const MADE_FROM = /^(?:verbal noun|instance noun|(?:active|passive) participle|elative degree) of\b/iu;

/** Whether the line only says what the word is made from. The dictionary form it names is then the verb itself, whose meanings stay in their order. */
export const isMadeFrom = (definition: Pick<Definition, 'text'>): boolean => MADE_FROM.test(definition.text);

const MADE_FROM_VERB = /^(?:verbal noun|instance noun|(?:active|passive) participle) of\b/iu;

/** Whether the line says that the word is made from a verb. The line stands under the word's own kind, noun or adjective. */
export const isMadeFromVerb = (definition: Pick<Definition, 'text'>): boolean => MADE_FROM_VERB.test(definition.text);

/**
 * The definitions with those of the kind of word before the others, each group in the dictionary's order. HiLight's own
 * definitions and lines naming a form keep their places. The same list when there is nothing to move.
 */
export function classFirst(definitions: Definition[], kind: ArabicClass | null): Definition[] {
  if (kind === null) return definitions;
  const isMeaning = (definition: Definition) => !definition.ownSense && !definition.formOf;
  const meanings = definitions.filter(isMeaning);
  const comesFirst = (definition: Definition) => isOfClass(definition, kind) && !isMadeFrom(definition);
  const ordered = [...meanings.filter(comesFirst), ...meanings.filter((d) => !comesFirst(d))];
  if (ordered.every((definition, at) => definition === meanings[at])) return definitions;
  let next = 0;
  return definitions.map((definition) => (isMeaning(definition) ? ordered[next++]! : definition));
}

/**
 * Arabic: of HiLight's own senses, a verb's only where the dictionary's `given` lines have a verb, and the others only
 * where they have another word; all of them when none would be left. A vowelled print keeps only its own lines
 * (arabic-vowels.ts), and the own senses must follow: وَضَعَ is "to put", not وَضْع "situation" (27 Dec 2026). Nouns and
 * adjectives are not told apart: many pages list a word under one of the two only (الدوري "league", "periodic").
 */
export function ofKindsIn(given: readonly Definition[], own: readonly Definition[], language: string): readonly Definition[] {
  if (!shortVowelsLeftOut(language)) return own;
  const kept = own.filter((sense) => given.some((definition) => isVerb(definition) === isVerb(sense)));
  return kept.length > 0 ? kept : own;
}
