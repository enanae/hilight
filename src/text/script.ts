/** Guessing a text's language from its writing system. */
import { primaryLanguage } from './word-key';

/** Scripts that point to a single language in LANGUAGES. Kana and Han are counted together and split afterwards. */
const SCRIPTS: { pattern: RegExp; language: string }[] = [
  { pattern: /\p{Script=Hangul}/u, language: 'ko' },
  { pattern: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u, language: 'zh' },
  { pattern: /\p{Script=Arabic}/u, language: 'ar' },
  { pattern: /\p{Script=Cyrillic}/u, language: 'ru' },
  { pattern: /\p{Script=Thai}/u, language: 'th' },
  { pattern: /\p{Script=Devanagari}/u, language: 'hi' },
];

/** Share of the letters one script needs to name the text's language. */
const MAJORITY = 0.6;
/** Share of kana among kana and Han from which a text counts as Japanese. */
const KANA_SHARE = 0.1;

/** Letters Ukrainian has and Russian has not, and the other way round: they part the two languages in Cyrillic. */
const UKRAINIAN_LETTER = /[іїєґ]/iu;
const RUSSIAN_LETTER = /[ыэёъ]/iu;

const LETTER = /\p{L}/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;

/**
 * The language a text's writing system points to, or null when it is
 * Latin-script or mixed without a clear majority: 'ko' for Hangul, 'ja' when
 * kana is present, 'zh' for Han without kana, 'ar' Arabic, 'ru' or 'uk'
 * Cyrillic, by the letters only one of the two has, 'th' Thai, 'hi' Devanagari. Letters are counted one per character, so a
 * Hangul syllable or a Han character weighs as much as one Latin letter.
 */
export function languageOfScript(sample: string): string | null {
  const counts = new Map<string, number>();
  let letters = 0;
  let kana = 0;
  let ukrainian = 0;
  let russian = 0;
  for (const char of sample) {
    if (!LETTER.test(char)) continue;
    letters++;
    if (KANA.test(char)) kana++;
    if (UKRAINIAN_LETTER.test(char)) ukrainian++;
    if (RUSSIAN_LETTER.test(char)) russian++;
    const script = SCRIPTS.find((s) => s.pattern.test(char));
    if (script) counts.set(script.language, (counts.get(script.language) ?? 0) + 1);
  }
  for (const [language, count] of counts) {
    if (count < letters * MAJORITY) continue;
    if (language === 'ru' && ukrainian > russian) return 'uk';
    return language === 'zh' && kana >= count * KANA_SHARE ? 'ja' : language;
  }
  return null;
}

/** Languages written right to left (the app's and their usual neighbours). */
const RIGHT_TO_LEFT = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'ckb', 'dv']);

/** Whether a language (a primary subtag, "ar") is written right to left. */
export function isRightToLeft(language: string): boolean {
  return RIGHT_TO_LEFT.has(primaryLanguage(language));
}

/**
 * The attributes of an element that holds the book's text outside the page (a sentence in Vocabulary, Sort, History):
 * its language, for the typeface and the voice, and its direction when it is written right to left, since the app's
 * own text around it runs left to right. Spread on the element: `<p {...bookText(language)}>`.
 */
export function bookText(language: string): { lang: string; dir?: 'rtl' } {
  return isRightToLeft(language) ? { lang: language, dir: 'rtl' } : { lang: language };
}

/**
 * The arrow from a form as printed to its dictionary form ("casa → casas"),
 * pointing the way the language is read: "←" in right-to-left text, where the
 * printed form stands on the right.
 */
export function formArrow(language: string): '→' | '←' {
  return isRightToLeft(language) ? '←' : '→';
}

/** Whether a language is written without spaces between its words (Japanese, Chinese, Thai and its neighbours). */
export function writtenWithoutSpaces(language: string): boolean {
  return ['ja', 'zh', 'th', 'lo', 'km', 'my'].includes(primaryLanguage(language));
}
