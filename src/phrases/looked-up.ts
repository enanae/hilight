/**
 * The lookups that decide which level a word shows, carried in a backup.
 *
 * Which word a spelling belongs to comes from the table of word forms, the saved words, how the reader reads it
 * (forms.readAs), and what looking it up gave. All but the last were in a backup, so on the reader's next phone a
 * looked-up word could follow another word than on this one, and show that word's level until it was looked up there
 * too (22 Dec 2026). Only the lookups that matter for a saved word are taken, and of those the table gives anyway none.
 */
import { spellingKeyOf } from '../text/word-key';
import type { FormStore } from './forms';

/** Per language, the looked-up words with the dictionary form each was given (the word itself: its own). */
export type LookedUpForms = Record<string, Record<string, string>>;

/** What is known of a language's words: the dictionary form each has without the lookups, and the word whose level each shows (level-forms.ts). */
interface Known extends Pick<FormStore, 'formWithoutLookups'> {
  levelWord(language: string, word: string): string;
}

/** Of the lookups kept on this device, those that lead a word to another saved word, or away from one, than the table does. */
export function lookupsForSavedWords(known: Known, language: string, lemmas: ReadonlyMap<string, string | null>, saved: ReadonlySet<string>): Record<string, string> {
  const isSaved = (word: string) => saved.has(word) || saved.has(spellingKeyOf(word, language));
  const found: Record<string, string> = {};
  for (const [word, form] of lemmas) {
    if (!form) continue;
    const without = known.formWithoutLookups(language, word);
    if (form === without) continue;
    const ledTo = [word, without, ...followed(form, lemmas)];
    if ([...ledTo, ...ledTo.map((one) => known.levelWord(language, one))].some(isSaved)) found[word] = form;
  }
  return found;
}

/** A dictionary form and those that lookups gave it in turn (сот is looked up as соты, which is looked up as сота). */
function followed(form: string, lemmas: ReadonlyMap<string, string | null>): Set<string> {
  const chain = new Set<string>();
  for (let next: string | null | undefined = form; next && !chain.has(next); next = lemmas.get(next)) chain.add(next);
  return chain;
}

/** The lookups of a backup that this device takes: not of a word looked up here, nor of one that shows a level here. */
export function lookupsToTake(given: Readonly<Record<string, string>>, here: ReadonlyMap<string, string | null>, showsLevel: (word: string) => boolean): Map<string, string> {
  return new Map(Object.entries(given).filter(([word]) => !here.get(word) && !showsLevel(word)));
}

/** A backup's field, cleaned of anything else. */
export function cleanLookedUpForms(value: unknown, isLanguage: (code: unknown) => boolean): LookedUpForms {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const isForm = (entry: [string, unknown]): entry is [string, string] => entry[0] !== '' && typeof entry[1] === 'string' && entry[1] !== '';
  return Object.fromEntries(
    Object.entries(value).flatMap(([language, words]) => (isLanguage(language) && typeof words === 'object' && words !== null ? [[language, Object.fromEntries(Object.entries(words).filter(isForm))]] : [])),
  );
}
