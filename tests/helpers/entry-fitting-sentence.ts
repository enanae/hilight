import type { SentenceTranslations } from '../../src/dictionary/sense-fit';
import { entryShowing } from '../../src/app/shown-definition';
import type { DictionaryEntry } from '../../src/types';

/** The entry as Practice and Sort list it for its word in a sentence, of which only the translation and the word's class are given. */
export function entryFittingSentence(entry: DictionaryEntry, translations: SentenceTranslations | null, wordClass?: string | null, language = 'xx'): DictionaryEntry {
  const around = { sentence: '', before: '', word: entry.word, after: '', ...(wordClass && { wordClass }) };
  return entryShowing(entry, { language, word: entry.word, around, translations }, null);
}
