/** How a word is read (Japanese kana, Chinese pinyin or Zhuyin), from the language's analyser. */
import { hasAnalyser, tokenize } from './tokenizer';

/** The word's reading, from the language's analyser when it is loaded; undefined without one, or when it is the word itself. */
export function readingOf(word: string, lang: string): string | undefined {
  if (!hasAnalyser(lang)) return undefined;
  const readings = tokenize(word, lang).map((token) => (token.isWord ? token.reading : token.text));
  const reading = readings.every((r) => r !== undefined) ? readings.join('') : undefined;
  return reading && reading !== word ? reading : undefined;
}
