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
 * One rule holds for every word (tests/level-agreement.test.ts checks it on the real tables of every language): the
 * word a level is saved under shows that level itself. A dictionary form can be a spelling that is usually another
 * word: "døra", the door, is a form of dør, and "dør" printed alone usually means "dies", a form of dø. Saved under
 * dør, the level of døra was moved to dø the next time the words were read, and the mark on døra was gone (22 Dec
 * 2026; common in Russian and Polish, where each verb is listed under its partner: могу, мочь, смочь). So:
 *
 * - until the reader marks a word of such a dictionary form, each of its words is shown as itself (formOf);
 * - marking one saves the dictionary form as a word of its own, which its spelling then is too (markedAs, and rule (b)
 *   in src/phrases/forms.ts), unless that spelling shows another word's level already: then the marked word is saved
 *   as itself, so that no mark changes a level the reader sees elsewhere.
 *
 * A word the reader gave a dictionary form by hand needs nothing here: the
 * correction makes that form its saved form (src/text/corrections.ts).
 */
import { capitalisesNouns, primaryLanguage, spellingKeyOf } from '../text/word-key';
import { forms, type FormStore } from '../phrases/forms';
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
  if (answer === undefined) following.set(language, (answer = !ANALYSED.has(primaryLanguage(language))));
  return answer;
};

/**
 * A dictionary form spelled as word keys spell it (src/text/word-key.ts): a lemma from a definition may carry what
 * keys leave out (Arabic vowel marks), and its capital stays, except in the languages that write every noun with a
 * capital (German Büffel is büffel, the word itself, see spellingKeyOf).
 */
const keyed = (language: string, word: string, form: string): string => (form === word ? form : spellingKeyOf(form, language));

/** The dictionary form the store of forms gives a word, whether or not that form's own spelling is another word. */
const dictionaryFormOf: FormOf = (store, language, word) => keyed(language, word, store.formOf(language, word));

/** The same without the lookups made on this device: what the reader's next phone gives, until the word is looked up there. */
const formWithoutLookups: FormOf = (store, language, word) => keyed(language, word, store.formWithoutLookups(language, word));

type FormOf = (store: FormStore, language: string, word: string) => string;

/** Whether the word is its own dictionary form, so that a level saved under it is the level it shows. */
const isItself = (store: FormStore, language: string, word: string, formOf: FormOf): boolean => keepsOwnLevel(language, word) || formOf(store, language, word) === word;

/** Whether the dictionaries let the word be a form of `form`, or that word itself. */
const canBe = (store: FormStore, language: string, word: string, form: string): boolean =>
  store.candidates(language, word).some((candidate) => candidate === form || spellingKeyOf(candidate, language) === form);

/** The word whose level a word shows. Asked of its own answer, it gives the same answer. */
function levelFormOf(store: FormStore, language: string, word: string, formOf: FormOf = dictionaryFormOf): string {
  const form = formOf(store, language, word);
  if (form === word || isItself(store, language, form, formOf)) return form;
  // The dictionary form's spelling is usually another word. The word may be a form of that one too ("llamas", of llama and of llamar).
  const usual = formOf(store, language, form);
  return usual !== word && canBe(store, language, word, usual) && isItself(store, language, usual, formOf) ? usual : word;
}

/** Whether a level saved under this very word is the word's own: the table lists it as a dictionary form, and the reader reads it as no other word. */
const isOwnRow = (store: FormStore, language: string, word: string): boolean => store.isDictionaryForm(language, word) && store.readingOf(language, word) === undefined;

/** The word a level given to a word is saved under, when `isSaved` tells the words saved so far. */
function markedAs(store: FormStore, language: string, word: string, isSaved: (word: string) => boolean): string {
  // A saved word is itself (rule (b)), also when it was saved a moment ago in the same change: a sort that gave "later" and "laat" levels at once.
  if (isSaved(word) && isOwnRow(store, language, word)) return word;
  const shown = levelFormOf(store, language, word);
  const form = dictionaryFormOf(store, language, word);
  // A word that shows a level sets that one; "pedidos", orders, is the noun pedido until pedir, which "pedido" alone usually is, has one.
  // So does one saved as itself: a sort of "lähtein" and "lähteä" undone took lähteä away first, and lähtein then belonged to lähde.
  if (isSaved(shown) || (shown !== word && shown === form)) return shown;
  // Only a dictionary form of the table is itself once saved (rule (b)), and only one the reader does not read as another word.
  if (form === word || !canBe(store, language, form, form) || store.readingOf(language, form) !== undefined) return shown;
  // The reader read the word as this form in the word panel: that decides. Else its spelling must not show another word's level.
  const readSo = store.readingOf(language, word) !== undefined;
  // That level can be two steps away: "tähän", looked up as tästä, shows the level of tämä.
  const showsAnother = isSaved(dictionaryFormOf(store, language, form)) || isSaved(levelFormOf(store, language, form));
  return readSo || !showsAnother ? form : shown;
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

/**
 * With these words, the forms of the nouns spelled like them: a noun is saved in lower case, so what "gute" is decides
 * which level "guten", a form of the noun Gute, shows (levelFormOf). Elsewhere the store names them already.
 */
function withNounForms(store: FormStore, language: string, words: string[]): string[] {
  if (!capitalisesNouns(language)) return words;
  return [...new Set(words.flatMap((word) => [word, ...storeSpellings(language, word).slice(1).flatMap((noun) => store.relatedForms(language, noun))]))];
}

export interface LevelForms extends WordForms {
  /** The word that a row saved on this device, another one or in a backup belongs to: itself where it is a dictionary form, whatever that spelling alone would show. */
  rowOf(language: string, saved: string): string;
}

/** The dictionary forms that word levels follow, from a store of the forms known. */
export function createLevelForms(store: FormStore): LevelForms {
  const itself = (language: string, word: string) => !follows(language) || keepsOwnLevel(language, word);
  return {
    formOf: (language, word) => (itself(language, word) ? word : levelFormOf(store, language, word)),
    markedAs: (language, word, isSaved) => (itself(language, word) ? word : markedAs(store, language, word, isSaved)),
    keepItself: (language, word) => {
      if (!itself(language, word)) store.readAs(language, word, word);
    },
    formsOf: (language, form) => (follows(language) ? followers(language, form, (spelling) => store.relatedForms(language, spelling)).filter((word) => levelFormOf(store, language, word) === form) : []),
    load: (language) => (follows(language) ? store.load(language) : Promise.resolve()),
    keep: (language, word) => {
      if (!follows(language)) return;
      store.keep(language, word);
      if (!store.settled(language) || keepsOwnLevel(language, word)) return;
      const shown = levelFormOf(store, language, word);
      if (levelFormOf(store, language, word, formWithoutLookups) !== shown) store.keepReading(language, word, shown);
    },
    rowOf: (language, saved) => (itself(language, saved) || isOwnRow(store, language, saved) ? saved : levelFormOf(store, language, saved)),
    subscribe: (listener) => store.subscribe((language, words, all) => follows(language) && listener(language, withNounForms(store, language, words), all)),
    relatedForms: (language, form) => (follows(language) ? followers(language, form, (spelling) => store.relatedForms(language, spelling)) : []),
    useSaved: (saved) => store.useSaved(saved),
    settled: (language) => !follows(language) || store.settled(language),
  };
}

export const levelForms: LevelForms = createLevelForms(forms);
