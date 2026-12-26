/** Questions about what a word's own page shows, answered from the language's description. */
import { descriptionOf } from './all';
import { known } from './shape';

/** Whether a word's history is shown through the characters printed in the book (Japanese, Chinese). */
export const showsPrintedCharacters = (language: string): boolean => descriptionOf(language)?.wordPage?.historyThroughCharacters === 'as printed';

/** Whether a word's history is shown through the Hanja the word can be written with (Korean). */
export const showsHanja = (language: string): boolean => descriptionOf(language)?.wordPage?.historyThroughCharacters === 'as Hanja';

/** The meanings of the language's prefixes and endings ("un-": "not"), written by hand; empty where nobody has. */
export const prefixesAndEndingsOf = (language: string): Readonly<Record<string, string>> => known(descriptionOf(language)?.wordPage?.prefixesAndEndings) ?? {};
