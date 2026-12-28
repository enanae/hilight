/**
 * What a Sort card looks its word up as: the word the card is headed with, so that the definition is that word's. The
 * card took the form the book uses most instead, so "ser" said "was" (era), "haben" said "had" and "bli" said "was"
 * (28 Dec 2026): the commonest verbs of every language with tables of forms.
 */
import type { SortItem } from '../pile/pile';
import { vocabulary } from '../vocab/vocabulary';

export interface CardLookup {
  word: string;
  /** How the book prints a word that has a capital wherever it stands ("Africa"), as a name has. */
  print: { printed?: string; opening?: boolean };
}

export function cardLookup(lang: string, item: Pick<SortItem, 'word' | 'shown'>): CardLookup {
  const dictionaryForm = vocabulary.levelWord(lang, item.word);
  const isWithCapital = item.shown !== undefined && item.shown !== dictionaryForm;
  return isWithCapital ? { word: item.word, print: { printed: item.shown!, opening: false } } : { word: dictionaryForm, print: {} };
}
