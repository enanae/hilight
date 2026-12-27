/**
 * The dictionary forms a Ukrainian or Russian name may have when it is printed in another case: Барселоні is
 * Барселона, Китаю is Китай. Wiktionary has pages for the case forms of its best-known names (Києві, Європі) and not
 * for the others, and the tables of forms leave names out, so "в Барселоні" showed "No definition was found" though
 * Барселона has a page (new text, 24 Dec 2026). Only asked for a word printed with a capital that has no page.
 */
import { primaryLanguage } from '../text/word-key';

/** An ending, and what the name may end in instead, most likely first ('' for nothing). Longer endings go first. */
type CaseRule = readonly [ending: string, ...endings: string[]];

const UKRAINIAN: readonly CaseRule[] = [
  ['ією', 'ія'],
  ['еєю', 'ея'],
  ['ові', ''],
  ['еві', 'ь', ''],
  ['єві', 'й'],
  ['ії', 'ія', 'ій'],
  ['ію', 'ія', 'ій'],
  ['ій', 'ія'],
  ['еї', 'ея', 'ей'],
  ['зі', 'га', 'за', 'з'],
  ['ці', 'ка', 'ця', 'ць'],
  ['сі', 'са', 'с', 'ха'],
  ['ою', 'а'],
  ['ею', 'я', 'а', 'ея'],
  ['ом', '', 'о'],
  ['ем', 'ь', ''],
  ['єм', 'й'],
  ['аю', 'ай', 'ая'],
  ['ю', 'я', 'ь', 'й'],
  ['я', 'й', 'ь'],
  ['и', 'а', ''],
  ['і', 'а', '', 'ь'],
  ['лу', 'ло', 'л', 'ла'],
  ['ку', 'ка', 'ко', 'к'],
  ['у', 'а', ''],
  ['ла', 'ло', 'л'],
  ['ка', 'ко', 'к'],
  ['ва', 'в', 'во'],
  ['а', ''],
];

const RUSSIAN: readonly CaseRule[] = [
  ['ией', 'ия'],
  ['ии', 'ия', 'ий'],
  ['ию', 'ия', 'ий'],
  ['ее', 'ея', 'ей'],
  ['ею', 'ея', 'ей'],
  ['ой', 'а'],
  ['ей', 'я', 'а'],
  ['ом', '', 'о'],
  ['ем', 'ь', 'й', ''],
  ['аю', 'ай', 'ая'],
  ['ае', 'ай', 'ая'],
  ['ю', 'я', 'ь', 'й'],
  ['я', 'й', 'ь'],
  ['ы', 'а', ''],
  ['и', 'а', 'я', 'ь'],
  ['е', 'а', '', 'ь'],
  ['у', 'а', ''],
  ['ва', 'в', 'во'],
  ['а', ''],
];

const RULES: Record<string, readonly CaseRule[]> = { uk: UKRAINIAN, ru: RUSSIAN };

/** Whether the language has rules for the cases of names. */
export const hasNameCases = (language: string): boolean => primaryLanguage(language) in RULES;

/** The fewest letters left once an ending is taken off: a shorter rest is too often another name. */
const MIN_STEM = 3;

/** The dictionary forms the printed name may have, most likely first; none for a language without rules. */
export function nameCaseForms(language: string, name: string): string[] {
  const rule = RULES[primaryLanguage(language)]?.find(([ending]) => name.endsWith(ending));
  if (!rule) return [];
  const [ending, ...endings] = rule;
  const stem = name.slice(0, -ending.length);
  return [...stem].length < MIN_STEM ? [] : endings.map((other) => stem + other);
}
