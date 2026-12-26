/** The second half of each language's description: phrases, a word's page and Practice. The first half is in ../all.ts. */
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
import { primaryLanguage } from '../primary-language';
import type { ReadingDescription } from '../shape';

const READING: readonly ReadingDescription[] = [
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

const DESCRIPTIONS: ReadonlyMap<string, ReadingDescription> = new Map(READING.map((description) => [description.code, description]));

/** What HiLight knows about a language that only matters once a book is open; undefined for a language it does not offer. */
export function readingDescriptionOf(language: string): ReadingDescription | undefined {
  return DESCRIPTIONS.get(primaryLanguage(language));
}
