/**
 * The dictionary forms a Ukrainian or Russian name may have when it is printed in another case: Барселоні is
 * Барселона, Китаю is Китай. Wiktionary has pages for the case forms of its best-known names (Києві, Європі) and not
 * for the others, and the tables of forms leave names out, so "в Барселоні" showed "No definition was found" though
 * Барселона has a page (new text, 24 Dec 2026). Only asked for a word printed with a capital that has no page.
 */
import { descriptionOf } from '../languages/all';
import { listed, type NameEnding } from '../languages/shape';

const endingsOf = (language: string): readonly NameEnding[] => listed(descriptionOf(language)?.dictionaryForm?.nameEndings);

/** Whether the language has rules for the cases of names. */
export const hasNameCases = (language: string): boolean => endingsOf(language).length > 0;

/** The fewest letters left once an ending is taken off: a shorter rest is too often another name. */
const MIN_STEM = 3;

/** The dictionary forms the printed name may have, most likely first; none for a language without rules. */
export function nameCaseForms(language: string, name: string): string[] {
  const rule = endingsOf(language).find(([ending]) => name.endsWith(ending));
  if (!rule) return [];
  const [ending, ...endings] = rule;
  const stem = name.slice(0, -ending.length);
  return [...stem].length < MIN_STEM ? [] : endings.map((other) => stem + other);
}
