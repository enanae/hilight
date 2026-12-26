/** The languages HiLight knows, their names, and which one a book or a new reader is taken to read. */
import { languageOfScript } from '../text/script';
import { languageOfWords } from '../text/language-of-words';
import { primaryLanguage } from '../text/word-key';

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ar', name: 'Arabic' },
  { code: 'ru', name: 'Russian' },
  { code: 'uk', name: 'Ukrainian' },
  { code: 'hi', name: 'Hindi' },
  { code: 'th', name: 'Thai' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'tr', name: 'Turkish' },
  { code: 'id', name: 'Indonesian' },
  { code: 'pl', name: 'Polish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'sv', name: 'Swedish' },
  { code: 'nb', name: 'Norwegian' },
  { code: 'da', name: 'Danish' },
  { code: 'fi', name: 'Finnish' },
] as const;

/** Codes books use for a language that LANGUAGES lists under another code. */
const LANGUAGE_ALIASES: Record<string, string> = { no: 'nb', nn: 'nb' };

/** The LANGUAGES code for a book's language subtag, or null when the list has no entry for it. */
export function appLanguage(code: string | null): string | null {
  const mapped = code === null ? null : (LANGUAGE_ALIASES[code] ?? code);
  return LANGUAGES.some((l) => l.code === mapped) ? mapped : null;
}

/**
 * A first guess at the language a new reader is learning, from the browser's
 * languages (navigator.languages): the first one listed after the reader's own
 * (the first), as a browser lists the languages its user reads. With no other
 * listed, the reader's own is the one they read already, not the one they learn:
 * the guess is then English, the language learned most, or Spanish for a reader
 * whose own is English (an English-only browser was guessed as learning English,
 * first-session break test, 17 Dec). Only languages in LANGUAGES are chosen; the
 * reader changes the guess under "I am learning".
 */
export function guessLearningLanguage(browserLanguages: readonly string[]): string {
  const codes = [...new Set(browserLanguages.map((tag) => primaryLanguage(tag)))].map(appLanguage);
  const [own, ...others] = codes;
  return others.find((code) => code !== null && code !== own) ?? (own === 'en' ? 'es' : 'en');
}

/** A language's name from LANGUAGES, or the code itself. */
export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

/** Where chooseBookLanguage() took a book's language from. */
export type LanguageSource = 'remembered' | 'script' | 'words' | 'tag' | 'current';

/**
 * The language to read a book in: the reader's remembered choice; else the
 * language the text's script points to, when the tag names another language or
 * none the app knows; else, in the Latin alphabet, the language the text's
 * common words clearly point to when the tag names another; else the tag;
 * else the current language.
 */
export function chooseBookLanguage(input: {
  remembered: string | null;
  tag: string | null;
  sample: string;
  current: string;
}): { language: string; source: LanguageSource } {
  const remembered = appLanguage(input.remembered);
  if (remembered) return { language: remembered, source: 'remembered' };
  const tagged = appLanguage(input.tag);
  const written = languageOfScript(input.sample);
  if (written && written !== tagged) return { language: written, source: 'script' };
  // In the Latin alphabet, the text's common words (story O2): a label that is plainly wrong gives way to them.
  const worded = written ? null : appLanguage(languageOfWords(input.sample));
  if (worded && worded !== tagged) return { language: worded, source: 'words' };
  if (tagged) return { language: tagged, source: 'tag' };
  return { language: input.current, source: 'current' };
}
