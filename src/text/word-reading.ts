/** How a word is read (Japanese kana, Chinese pinyin or Zhuyin), from the language's analyser. */
import { hasKanji } from './furigana';
import { hasAnalyser, tokenize, type Token } from './tokenizer';

/** How one token is read: its reading, or its text when it holds no character that needs one (kana, punctuation). */
const tokenReading = (token: Token): string | undefined => token.reading ?? (hasKanji(token.text) ? undefined : token.text);

/** The word's reading, from the language's analyser when it is loaded; undefined without one, or when it is the word itself. */
export function readingOf(word: string, lang: string): string | undefined {
  if (!hasAnalyser(lang)) return undefined;
  const readings = tokenize(word, lang).map(tokenReading);
  const reading = readings.every((r) => r !== undefined) ? readings.join('') : undefined;
  return reading && reading !== word ? reading : undefined;
}
