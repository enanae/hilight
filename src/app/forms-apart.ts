/**
 * Words whose forms have different levels (R21 design A): nothing changes when a book opens; the forms keep their own
 * levels (vocabulary.ts, `apart`) and the chapter's end asks about them, side by side (chapter-end.tsx). "Give each the
 * level set last" matches them, with one Undo in the card; "Leave them as they are" keeps them apart and is not asked
 * again for those words (kept per language).
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { vocabulary } from '../vocab/vocabulary';
import type { MessagePlace } from './state';

const LEFT_KEY = 'hilight-forms-left';

/** Bumped when the reader leaves words as they are, so that the chapter's end asks again. */
export const formsLeftVersion = signal(0);

function leftIn(language: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(readStored(`${LEFT_KEY}:${language}`) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((word): word is string => typeof word === 'string') : []);
  } catch {
    return new Set();
  }
}

/** The words to ask about at a chapter's end: forms at different levels, not left as they are by the reader. */
export function formsToAsk(language: string): { word: string; forms: string[] }[] {
  void formsLeftVersion.value;
  const left = leftIn(language);
  return vocabulary.apart(language).filter(({ word }) => !left.has(word));
}

/** The reader left these words' forms at their own levels: not asked again. */
export function leaveFormsApart(language: string, words: string[]): void {
  const left = leftIn(language);
  for (const word of words) left.add(word);
  writeStored(`${LEFT_KEY}:${language}`, JSON.stringify([...left]));
  formsLeftVersion.value++;
}

/** Where the message of a match the reader asked for goes (actions.ts), while it is made: the card that asked. */
export const matchingAt: { current: { place: MessagePlace; key: string } | null } = { current: null };

/** Give each of these words and its forms one level, the one set last; the message and its Undo go in the card (`at`). */
export async function matchFormsAt(language: string, words: string[], at: { place: MessagePlace; key: string }): Promise<void> {
  matchingAt.current = at;
  try {
    await vocabulary.matchForms(language, words);
  } finally {
    matchingAt.current = null;
  }
}
