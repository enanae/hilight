/** Questions about how a language is written, answered from its description. */
import { descriptionOf } from './all';
import type { BookFont, SavedSpelling } from './shape';

/** Whether the language is written without spaces between its words (Japanese, Chinese, Thai and its neighbours). */
export const writtenWithoutSpaces = (language: string): boolean => descriptionOf(language)?.writing?.spacesBetweenWords === 'no';

/** Whether the language is written from right to left. */
export const isRightToLeft = (language: string): boolean => descriptionOf(language)?.writing?.rightToLeft === 'yes';

/** Whether the language writes every noun with a capital (German, Luxembourgish). */
export const capitalisesNouns = (language: string): boolean => descriptionOf(language)?.writing?.nounsHaveCapitals === 'yes';

/** Whether ordinary words have a capital in names of several words (Supreme Court). */
export const namesHoldOrdinaryWords = (language: string): boolean => descriptionOf(language)?.writing?.capitalsInLongNames === 'yes';

/** Whether the language is written in two sets of characters, Traditional and Simplified, whose words share a level. */
export const hasTwoSetsOfCharacters = (language: string): boolean => descriptionOf(language)?.writing?.twoSetsOfCharacters === 'yes';

/** The language's own rules for how its words are saved and compared, or undefined where it has none. */
export const savedSpellingOf = (language: string): SavedSpelling | undefined => {
  const rules = descriptionOf(language)?.writing?.savedSpelling;
  return typeof rules === 'object' ? rules : undefined;
};

/** The language's own typeface for a book, or undefined where it takes the one for the Latin alphabet. */
export const bookFontOf = (language: string): BookFont | undefined => {
  const font = descriptionOf(language)?.writing?.bookFont;
  return typeof font === 'object' ? font : undefined;
};
