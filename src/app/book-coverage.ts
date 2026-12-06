/**
 * How much of the open book's text the reader knows, counted by how often each word comes up (study D1-A): the bottom
 * bar's "64% known" and the Settings hint that names it read the same count.
 */
import { useMemo } from 'preact/hooks';
import { bookCoverage, type Coverage } from '../vocab/coverage';
import { vocabulary } from '../vocab/vocabulary';
import { openBookWords } from './book-words';
import { offPath } from './level-order';
import { language, levels, vocabularyVersion } from './state';

/** The open book's words in their levels; null until the book's words are counted, or with no book open. */
export function useBookCoverage(): Coverage | null {
  const config = levels.value;
  const lang = language.value;
  const version = vocabularyVersion.value;
  const words = openBookWords();
  const off = offPath.value;
  return useMemo(() => (words ? bookCoverage(words, (word) => vocabulary.level(lang, word), config, off) : null), [words, config, lang, version, off]);
}
