/**
 * The parts to show for a Japanese or Chinese word the dictionary has no entry for (first-page check, 8 Dec 2026):
 * 暮方 "dusk", 洛中 "inside the capital" and 仏具 "Buddhist altar fittings" have no page, but each of their characters
 * has one, and a reader of characters reads the word from them.
 */
import { descriptionOf } from '../languages/all';
import { thaiParts } from './thai-words';

/**
 * The characters of a Japanese or Chinese word of two to four characters written only in Han characters, the words of
 * a Thai word (thaiParts), or undefined.
 */
export function characterParts(lang: string, word: string): string[] | undefined {
  const smaller = descriptionOf(lang)?.words?.smallerWords;
  if (smaller === 'the words in it') return thaiParts(word);
  const characters = [...word];
  if (smaller !== 'its characters' || characters.length < 2 || characters.length > 4) return undefined;
  return characters.every((c) => /\p{Script=Han}/u.test(c)) ? characters : undefined;
}

