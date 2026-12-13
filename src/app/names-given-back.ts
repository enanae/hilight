/**
 * Once per language: names an earlier version made of a name and an ordinary word ("Ginny Ahora") go back to their
 * words, so the ordinary word is read and counted again (Ane, 13 Dec 2026). See splitMixedNames in corrections.ts.
 */
import { tableForm } from '../forms/registry';
import { commonWords } from '../phrases/grammar-words';
import { readStored, writeStored } from '../storage';
import { linkingWords } from '../text/name-guess';
import { normalizeWord } from '../text/tokenizer';
import { splitMixedNames } from './corrections';

/** localStorage: the languages whose names have been checked, { "es": "2026-12-13T19:00:00.000Z" }. */
export const NAMES_GIVEN_BACK_KEY = 'hilight-names-given-back';

function checked(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readStored(NAMES_GIVEN_BACK_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Whether a word is an ordinary word of the language, by what is known without looking it up. */
function ordinary(language: string): (word: string) => boolean {
  const common = commonWords(language);
  return (word) => common(normalizeWord(word, language)) || tableForm(language, word) !== null;
}

/** Give back the ordinary words glued onto names, once for the language. Returns the words given back. */
export function giveBackWordsInNames(language: string): string[] {
  if (checked()[language]) return [];
  writeStored(NAMES_GIVEN_BACK_KEY, JSON.stringify({ ...checked(), [language]: new Date().toISOString() }));
  return splitMixedNames(language, ordinary(language), linkingWords(language));
}
