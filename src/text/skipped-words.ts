/**
 * The words the reader put outside the levels with Not for me (story SP11), per language, as the tokenizer marks them.
 * Kept apart from the tokenizer so that app/corrections.ts can set them before any text is split without bringing the
 * whole word splitter into the start page's first download (launch checklist 4.7).
 */
import { primaryLanguage } from './word-key';

/** Per language (primary subtag): the words put outside the levels with Not for me, by key. */
const skippedWords = new Map<string, ReadonlySet<string>>();


/** Use these Not for me words for a language from now on; an empty set drops them. */
export function setSkippedWords(language: string, words: ReadonlySet<string>): void {
  if (words.size > 0) skippedWords.set(primaryLanguage(language), words);
  else skippedWords.delete(primaryLanguage(language));
}

/** The Not for me words of the locale's language, if any. */
export function skippedWordsIn(locale: string): ReadonlySet<string> | undefined {
  return skippedWords.get(primaryLanguage(locale));
}

/** The language's set-aside words as one text (for splitting-key.ts). */
export const skippedWordsKey = (language: string): string => [...(skippedWordsIn(language) ?? [])].sort().join('\n');
