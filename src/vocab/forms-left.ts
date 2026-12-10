/**
 * Words whose forms the reader chose to leave at their own levels ("Leave them as they are" at a chapter's end, R21
 * design A): never joined on their own after that, and not asked about again. Kept per language.
 */
import { readStored, writeStored } from '../storage';

const LEFT_KEY = 'hilight-forms-left';

export function formsLeft(language: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(readStored(`${LEFT_KEY}:${language}`) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((word): word is string => typeof word === 'string') : []);
  } catch {
    return new Set();
  }
}

export function leaveForms(language: string, words: string[]): void {
  const left = formsLeft(language);
  for (const word of words) left.add(word);
  writeStored(`${LEFT_KEY}:${language}`, JSON.stringify([...left]));
}
