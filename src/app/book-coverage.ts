/**
 * How much of the open book's text the reader knows, counted by how often each word comes up (study D1-A): the bottom
 * bar's "64% known" and the Settings hint that names it read the same count.
 */
import { useMemo } from 'preact/hooks';
import type { Coverage } from '../vocab/coverage';
import { openBookWords } from './book-words';
import { bookCoverageNow } from './known-share';
import { offPath } from './level-order';
import { language, levels, vocabularyVersion } from './state';

/**
 * A book's words in their levels (known-share.ts), worked out again when a level, the levels left out of practice or a
 * word's level changes (`version`: the vocabulary's, or the one a closed panel keeps showing); null without words.
 */
export function useCoverageOf(words: ReadonlyMap<string, number> | null, lang: string, version: number = vocabularyVersion.value): Coverage | null {
  const config = levels.value;
  const off = offPath.value;
  return useMemo(() => (words ? bookCoverageNow(words, lang) : null), [words, config, lang, version, off]);
}

/** The open book's words in their levels; null until the book's words are counted, or with no book open. */
export function useBookCoverage(): Coverage | null {
  return useCoverageOf(openBookWords(), language.value);
}
