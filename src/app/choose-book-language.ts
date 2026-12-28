/** Which language a book is read in. Apart from languages.ts, which the start page downloads: this is asked once a book opens. */
import { isForeignBlock, readsAsEnglish } from '../text/foreign-blocks';
import { languageOfWords } from '../text/language-of-words';
import { languageOfScript } from '../text/script';
import { appLanguage } from './languages';

/** Where chooseBookLanguage() took a book's language from; `unlike`: the current one, which the text is plainly not in. */
export type LanguageSource = 'remembered' | 'script' | 'words' | 'tag' | 'current' | 'unlike';

/**
 * The language to read a book in: the reader's remembered choice; else the
 * language the text's script points to, when the tag names another language or
 * none the app knows; else, in the Latin alphabet, the language the text's
 * common words clearly point to when the tag names another; else the tag;
 * else English for a short text that reads as English, whose words could not be pressed in another
 * language (foreign-blocks.ts; heuristic walkthrough, 28 Dec 2026); else the current language.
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
  if (readsAsEnglish(input.sample)) return { language: 'en', source: 'words' };
  return { language: input.current, source: isForeignBlock(input.sample, input.current) ? 'unlike' : 'current' };
}
