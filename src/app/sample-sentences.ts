/** Each language's short sentence, and two words of it: the font preview in Settings and the start page's drawn page. */
import { descriptionOf } from '../languages/all';
import { ENGLISH } from '../languages/english';
import type { Sample } from '../languages/shape';
import { isRightToLeft } from '../languages/writing';

const sampleOf = (code: string): Sample | undefined => descriptionOf(code)?.offered?.sample;
const ENGLISH_SAMPLE = ENGLISH.offered.sample;

/** The font preview's sentence in a language (English when the language has none), with the text direction to set. */
export function fontSample(code: string): { text: string; lang: string; dir: 'ltr' | 'rtl' } {
  const text = sampleOf(code)?.sentence;
  if (text === undefined) return { text: ENGLISH_SAMPLE.sentence, lang: 'en', dir: 'ltr' };
  return { text, lang: code, dir: isRightToLeft(code) ? 'rtl' : 'ltr' };
}

/** A new word and a word being learned in the language (English words when the language has none), with its tag and direction. */
export function sampleWords(code: string): { words: readonly [string, string]; lang: string; dir: 'ltr' | 'rtl' } {
  const words = sampleOf(code)?.words;
  if (words === undefined) return { words: ENGLISH_SAMPLE.words, lang: 'en', dir: 'ltr' };
  return { words, lang: code, dir: isRightToLeft(code) ? 'rtl' : 'ltr' };
}

/** The font preview's sentence cut around its fox and its dog, for the start page's small drawn page (story GS1). */
export interface SamplePage {
  before: string;
  fox: string;
  between: string;
  dog: string;
  after: string;
  lang: string;
  dir: 'ltr' | 'rtl';
}

/** The sentence of fontSample cut at its two sample words, the fox first; null when either is not found in it. */
export function samplePage(code: string): SamplePage | null {
  const { text, lang, dir } = fontSample(code);
  const [fox, dog] = sampleOf(lang)?.wordsInSentence ?? sampleWords(lang).words;
  const foxAt = text.indexOf(fox);
  const dogAt = foxAt < 0 ? -1 : text.indexOf(dog, foxAt + fox.length);
  if (foxAt < 0 || dogAt < 0) return null;
  return {
    before: text.slice(0, foxAt),
    fox,
    between: text.slice(foxAt + fox.length, dogAt),
    dog,
    after: text.slice(dogAt + dog.length),
    lang,
    dir,
  };
}
