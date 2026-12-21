/**
 * The dictionary forms that word levels follow (see vocabulary.ts): the store
 * of forms known on this device (src/phrases/forms.ts), the same one the saved
 * phrases use, with the words that keep a level of their own left out:
 *
 * - every word of a language with word data (Japanese, Korean, Chinese): its
 *   saved form is already the dictionary form the analyser gives, and saved
 *   words are moved by that conversion (src/app/analysers.ts), not here;
 * - words the reader joined, and names, as the reader's corrections list them;
 * - words the reader chose to keep as their own dictionary form (a dictionary-form
 *   correction to the word itself, made in the popup's "Status follows" when a
 *   table of forms gives the word other dictionary forms).
 *
 * A word the reader gave a dictionary form by hand needs nothing here: the
 * correction makes that form its saved form (src/text/corrections.ts).
 */
import { capitalisesNouns, spellingKeyOf } from '../text/word-key';
import { forms } from '../phrases/forms';
import { correctionsFor, type Corrections } from '../text/corrections';
import type { WordForms } from './vocabulary';

/** Languages whose saved words are the forms an analyser gives (src/text/analysers/index.ts). */
const ANALYSED = new Set(['ja', 'ko', 'zh']);

/** Per corrections object: the joined words and names, which keep their own level. */
const ownLevel = new WeakMap<Corrections, Set<string>>();

function keepsOwnLevel(language: string, word: string): boolean {
  const corrections = correctionsFor(language);
  if (!corrections) return false;
  let words = ownLevel.get(corrections);
  if (!words) ownLevel.set(corrections, (words = new Set([...corrections.joins, ...corrections.names, ...corrections.forms.filter((f) => !f.at && f.printed === f.form).map((f) => f.printed)])));
  return words.has(word);
}

/** Per language tag: whether its levels follow dictionary forms (asked for every word marked, so kept). */
const following = new Map<string, boolean>();
const follows = (language: string) => {
  let answer = following.get(language);
  if (answer === undefined) following.set(language, (answer = !ANALYSED.has(language.toLowerCase().split('-')[0] ?? '')));
  return answer;
};

/**
 * The dictionary form a word's level follows, spelled as word keys spell it (src/text/word-key.ts): a lemma from a
 * definition may carry what keys leave out (Arabic vowel marks), and its capital stays, except in the languages that
 * write every noun with a capital (German Büffel is büffel, the word itself, see spellingKeyOf).
 */
function levelFormOf(language: string, word: string): string {
  const form = forms.formOf(language, word);
  return form === word ? form : spellingKeyOf(form, language);
}

/**
 * The spellings the store of forms may know a saved form under: in a language that writes nouns with a capital, the
 * saved büffel is the store's Büffel too (see levelFormOf).
 */
function storeSpellings(language: string, form: string): string[] {
  if (!capitalisesNouns(language)) return [form];
  const [initial = '', ...rest] = [...form];
  const capital = initial.toLocaleUpperCase(language) + rest.join('');
  return capital === form ? [form] : [form, capital];
}

/** The words of the store whose level follows `form`, through any of its spellings, but not `form` itself. */
function followers(language: string, form: string, list: (spelling: string) => readonly string[]): string[] {
  const found = new Set<string>();
  for (const spelling of storeSpellings(language, form)) for (const word of list(spelling)) if (word !== form && !keepsOwnLevel(language, word)) found.add(word);
  return [...found];
}

export const levelForms: WordForms = {
  formOf: (language, word) => (follows(language) && !keepsOwnLevel(language, word) ? levelFormOf(language, word) : word),
  formsOf: (language, form) => (follows(language) ? followers(language, form, (spelling) => forms.formsOf(language, spelling)) : []),
  load: (language) => (follows(language) ? forms.load(language) : Promise.resolve()),
  keep: (language, word) => {
    if (follows(language)) forms.keep(language, word);
  },
  subscribe: (listener) => forms.subscribe((language, words, all) => follows(language) && listener(language, words, all)),
  relatedForms: (language, form) => (follows(language) ? followers(language, form, (spelling) => forms.relatedForms(language, spelling)) : []),
  useLevels: (rankOf, version) => forms.useLevels(rankOf, version),
  settled: (language) => !follows(language) || forms.settled(language),
};
