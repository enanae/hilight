/** Questions about how a language is written, answered from its description. */
import { descriptionOf } from './all';
import { known, type BookFont, type SavedSpelling } from './shape';

/** Whether the language is written without spaces between its words (Japanese, Chinese, Thai and its neighbours). */
export const writtenWithoutSpaces = (language: string): boolean => descriptionOf(language)?.writing?.spacesBetweenWords === 'no';

/** Whether one word may be written with spaces in it, as the syllables of Vietnamese người yêu are. */
export const spacesInsideWords = (language: string): boolean => descriptionOf(language)?.words?.afterDividing === 'join syllables';

/** Whether the language is written from right to left. */
export const isRightToLeft = (language: string): boolean => descriptionOf(language)?.writing?.rightToLeft === 'yes';

/** Whether the language writes every noun with a capital (German, Luxembourgish). */
export const capitalisesNouns = (language: string): boolean => descriptionOf(language)?.writing?.nounsHaveCapitals === 'yes';

/** Whether ordinary words have a capital in names of several words (Supreme Court). */
export const namesHoldOrdinaryWords = (language: string): boolean => descriptionOf(language)?.writing?.capitalsInLongNames === 'yes';

/** Whether the language is written in two sets of characters, Traditional and Simplified, whose words share a level. */
export const hasTwoSetsOfCharacters = (language: string): boolean => descriptionOf(language)?.writing?.twoSetsOfCharacters === 'yes';

/** The language's own rules for how its words are saved and compared, or undefined where it has none. */
export const savedSpellingOf = (language: string): SavedSpelling | undefined => known(descriptionOf(language)?.writing?.savedSpelling);

/** The language's own typeface for a book, or undefined where it takes the one for the Latin alphabet. */
export const bookFontOf = (language: string): BookFont | undefined => known(descriptionOf(language)?.writing?.bookFont);

/** Whether print leaves the short vowels out, so that one spelling is several words (Arabic). */
export const shortVowelsLeftOut = (language: string): boolean => descriptionOf(language)?.writing?.shortVowelsLeftOut === 'yes';
