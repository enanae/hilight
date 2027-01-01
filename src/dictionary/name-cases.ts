/**
 * The dictionary forms a Ukrainian, Russian or Polish name may have when it is printed in another case: Барселоні is
 * Барселона, Китаю is Китай. Wiktionary has pages for the case forms of its best-known names (Києві, Європі) and not
 * for the others, and the tables of forms leave names out, so "в Барселоні" showed "No definition was found" though
 * Барселона has a page (new text, 24 Dec 2026). Only asked for a word printed with a capital that has no page.
 */
import { readingDescriptionOf } from '../languages/reading/all';
import { listed } from '../languages/shape';

const endingsOf = (language: string): readonly string[] => listed(readingDescriptionOf(language)?.wordPage?.nameEndings);

/** Whether the language has rules for the cases of names. */
export const hasNameCases = (language: string): boolean => endingsOf(language).length > 0;

/** The fewest letters left once an ending is taken off: a shorter rest is too often another name. */
const MIN_STEM = 3;

/** The dictionary forms the printed name may have, most likely first; none for a language without rules. */
export function nameCaseForms(language: string, name: string): string[] {
  const rule = endingsOf(language)
    .map((written) => written.split(' '))
    .find(([ending = '']) => name.endsWith(ending));
  if (!rule) return [];
  const [ending = '', ...endings] = rule;
  const stem = name.slice(0, -ending.length);
  return [...stem].length < MIN_STEM ? [] : endings.map((other) => (other === '-' ? stem : stem + other));
}
