/**
 * The definition the reader picked for a word, on whichever of its forms: Finnish "in the world, on earth", picked for
 * ihmettä while reading, is the definition of ihme in Vocabulary and Practice, and the other way round. The picks
 * themselves are kept per spelling (sense-picks.ts).
 */
import { spellingKeyOf } from '../text/word-key';
import { forgetPick, pickedSense, pickSense } from './sense-picks';
import { spellingsOf } from './word-spellings';

/** The definitions picked for the word, as text: its own first, then those picked on another form of it. */
export function definitionsPicked(language: string, word: string): string[] {
  return [...new Set(spellingsOf(language, word).flatMap((spelling) => pickedSense(language, spelling) ?? []))];
}

/** Whether the reader has picked a definition for the word or a form of it. */
export const hasPick = (language: string, word: string): boolean => definitionsPicked(language, word).length > 0;

/**
 * Keep the reader's pick for the word. It replaces what was picked on another form of the word, so that the last pick
 * is the one every screen shows. Returns the undo.
 */
export function pickDefinition(language: string, word: string, text: string): () => void {
  const own = spellingKeyOf(word, language);
  const before = spellingsOf(language, word)
    .map((spelling) => ({ spelling, pick: pickedSense(language, spelling) }))
    .filter(({ spelling, pick }) => pick !== null || spelling === own);
  for (const { spelling } of before) pickSense(language, spelling, text);
  return () => {
    for (const { spelling, pick } of before) {
      if (pick === null) forgetPick(language, spelling);
      else pickSense(language, spelling, pick);
    }
  };
}
