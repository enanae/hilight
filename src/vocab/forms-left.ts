/**
 * Words whose forms the reader chose to leave at their own levels ("Leave them as they are" at a chapter's end): never
 * joined on their own after that, and not asked about again. So are the words whose joined forms the reader gave back their
 * own levels with Undo (takeBackChange in changes.ts), also right after "Give each the level set last". Kept per language, by
 * the dictionary form.
 */
import { readStored, writeStored } from '../storage';

/** Kept per language, under this key followed by ":" and the language's code. */
export const FORMS_LEFT_KEY = 'hilight-forms-left';

export function formsLeft(language: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(readStored(`${FORMS_LEFT_KEY}:${language}`) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((word): word is string => typeof word === 'string') : []);
  } catch {
    return new Set();
  }
}

export function leaveForms(language: string, words: string[]): void {
  const left = formsLeft(language);
  for (const word of words) left.add(word);
  writeStored(`${FORMS_LEFT_KEY}:${language}`, JSON.stringify([...left]));
}

/** Every language's words left as they are, for a backup: { "es": ["casa"] }. */
export function allFormsLeft(languages: readonly string[]): Record<string, string[]> {
  const left = languages.map((language): [string, string[]] => [language, [...formsLeft(language)]]);
  return Object.fromEntries(left.filter(([, words]) => words.length > 0));
}

/** Words from a backup, by language; undefined when none is left. */
export function cleanFormsLeft(value: unknown): Record<string, string[]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const kept = Object.entries(value)
    .map(([language, words]): [string, string[]] => [language, Array.isArray(words) ? words.filter((w): w is string => typeof w === 'string' && w !== '') : []])
    .filter(([language, words]) => /^[a-z]{2,3}$/u.test(language) && words.length > 0);
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** Restored words join this device's: a word left as it is on either device stays so. */
export function mergeFormsLeft(restored: Record<string, string[]>): void {
  for (const [language, words] of Object.entries(restored)) leaveForms(language, words);
}
