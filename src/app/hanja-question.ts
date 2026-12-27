/**
 * Who is asked whether to show hanja beside Korean words (HanjaQuestion.tsx): a reader who has not said, at the first
 * three words that have them.
 */
import { readStored, writeStored } from '../storage';
import { showsHanja } from './state';

export const HANJA_ASKED_KEY = 'hilight-hanja-asked';
/** How many different words ask before the question stops coming. */
export const ASKS_AT_MOST = 3;

export function askedForHanja(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(HANJA_ASKED_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether `word` asks: the reader has not answered, and it is one of the first three words to ask. */
export function asksForHanja(word: string): boolean {
  if (showsHanja.value !== null) return false;
  const asked = askedForHanja();
  return asked.includes(word) || asked.length < ASKS_AT_MOST;
}

export function noteAskedForHanja(word: string): void {
  const asked = askedForHanja();
  if (!asked.includes(word)) writeStored(HANJA_ASKED_KEY, JSON.stringify([...asked, word]));
}
