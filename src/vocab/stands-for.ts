/** Matching a word in the text to a saved word, which is often its dictionary form. */
import { vocabulary } from './vocabulary';

/** Whether a word as the text keys it is the saved word, or a form that shows (and sets) its level ("comí" for "comer"). */
export function standsFor(key: string, word: string, language: string): boolean {
  return key === word || vocabulary.levelWord(language, key) === word;
}
