/**
 * The descriptions of the 23 languages HiLight offers, and the few facts it needs about others a book may be in. What
 * matters only once a book is open is in reading/all.ts, so that the start page does not load it.
 */
import { ARABIC } from './arabic';
import { CHINESE } from './chinese';
import { DANISH } from './danish';
import { DUTCH } from './dutch';
import { ENGLISH } from './english';
import { FINNISH } from './finnish';
import { FRENCH } from './french';
import { GERMAN } from './german';
import { HINDI } from './hindi';
import { INDONESIAN } from './indonesian';
import { ITALIAN } from './italian';
import { JAPANESE } from './japanese';
import { KOREAN } from './korean';
import { NORWEGIAN } from './norwegian';
import { POLISH } from './polish';
import { PORTUGUESE } from './portuguese';
import { RUSSIAN } from './russian';
import { SPANISH } from './spanish';
import { SWEDISH } from './swedish';
import { THAI } from './thai';
import { TURKISH } from './turkish';
import { UKRAINIAN } from './ukrainian';
import { VIETNAMESE } from './vietnamese';
import { OTHER_LANGUAGES } from './others';
import { primaryLanguage } from './primary-language';
import type { LanguageDescription, LanguageOfABook } from './shape';

/** In the order the app lists them. */
export const OFFERED: readonly LanguageDescription[] = [
  ENGLISH,
  SPANISH,
  FRENCH,
  GERMAN,
  ITALIAN,
  PORTUGUESE,
  KOREAN,
  JAPANESE,
  CHINESE,
  ARABIC,
  RUSSIAN,
  UKRAINIAN,
  HINDI,
  THAI,
  VIETNAMESE,
  TURKISH,
  INDONESIAN,
  POLISH,
  DUTCH,
  SWEDISH,
  NORWEGIAN,
  DANISH,
  FINNISH,
];

/** Every language HiLight knows something about. */
export const DESCRIBED: readonly LanguageOfABook[] = [...OTHER_LANGUAGES, ...OFFERED];

const DESCRIPTIONS: ReadonlyMap<string, LanguageOfABook> = new Map(DESCRIBED.map((description) => [description.code, description]));

/** What HiLight knows about a language ("pt-BR", "de"); undefined for one it knows nothing about. */
export function descriptionOf(language: string): LanguageOfABook | undefined {
  return DESCRIPTIONS.get(primaryLanguage(language));
}
