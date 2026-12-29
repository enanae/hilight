/**
 * What a printed word without an entry may be spelled as in the dictionary, in every language that has such a question,
 * likeliest first: a Hindi word in its other spellings (hindi-spelling.ts), and a Russian or Ukrainian one with a Latin
 * letter typed in it (вiн for він, 29 Dec 2026) or with a small word after a hyphen (послухай-но "just listen", дай-ка).
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { listed } from '../languages/shape';
import { otherSpellings } from '../languages/words';
import { hindiSpellings } from './hindi-spelling';

/** The Cyrillic letter that a Latin one looks like. */
const CYRILLIC_FOR: Readonly<Record<string, string>> = { a: 'а', c: 'с', e: 'е', i: 'і', o: 'о', p: 'р', x: 'х', y: 'у', ï: 'ї', ë: 'ё' };

/** The word with the Latin letters that look like Cyrillic ones put right; one that is all Latin (mac) is left as it is. */
const withCyrillicLetters = (word: string): string =>
  /\p{Script=Cyrillic}/u.test(word) ? word.replace(/\p{Script=Latin}/gu, (letter) => CYRILLIC_FOR[letter] ?? letter) : word;

function withoutSmallWord(language: string, word: string): string {
  const added = listed(readingDescriptionOf(language)?.wordPage?.smallWordsAfterHyphen).find((small) => word.endsWith(`-${small}`));
  return added ? word.slice(0, -added.length - 1) : word;
}

export async function spellingsToTry(language: string, word: string): Promise<string[]> {
  const hindi = otherSpellings(language) === 'without nukta' ? await hindiSpellings(word) : [];
  const spelled = withCyrillicLetters(word);
  return [...new Set([...hindi, spelled, withoutSmallWord(language, spelled)])].filter((spelling) => spelling !== word);
}
