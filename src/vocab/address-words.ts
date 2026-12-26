/** The family words a language uses for "I" and "you", which each such word's page shows (its description lists them). */
import { readingDescriptionOf } from '../languages/reading/all';
import { listed, type AddressGroup, type AddressWord } from '../languages/shape';

/** The spellings a row's word stands for: "bố/ba" is bố and ba. */
export function spellingsOf(row: AddressWord): string[] {
  return row.word.split('/');
}

/** The family words a word's page shows, by age group: none where the word is not one of them. */
export function familyWordsWith(word: string, language: string): readonly AddressGroup[] {
  const groups = listed(readingDescriptionOf(language)?.wordPage?.familyWordsForYou);
  const key = word.normalize('NFC').toLowerCase();
  return groups.some((group) => group.words.some((row) => spellingsOf(row).includes(key))) ? groups : [];
}
