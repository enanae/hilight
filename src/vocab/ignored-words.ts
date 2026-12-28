/**
 * Which words the reader ignores: the one place that decides it, for the page, every count and list, Sort and Practice.
 *
 * An ignored word is kept in one of two ways. A name (Rosa, 해리) is kept as it is printed, among the reader's
 * corrections (src/app/corrections.ts), and only that spelling is ignored. Any other word is kept in the list of
 * not-for-me.ts, and all its forms are ignored with it (Ane, 28 Dec 2026): after Ignore on "quema", "quemar" stood in
 * Vocabulary as Learning still. An ignored word keeps the level it had, which Stop ignoring gives back.
 */
import { correctionsFor } from '../text/corrections';
import { levelForms } from './level-forms';
import { notForMe, setNotForMe } from './not-for-me';
import { vocabulary } from './vocabulary';

type Asked = (word: string) => boolean;
const NONE: Asked = () => false;

/** Whether a word of the language is ignored with all its forms, whichever form was pressed. */
export function ignoredInEveryForm(language: string): Asked {
  const ignored = notForMe(language);
  if (ignored.size === 0) return NONE;
  const levelWords = new Set(Array.from(ignored, (word) => vocabulary.levelWord(language, word)));
  return (word) => levelWords.has(vocabulary.levelWord(language, word));
}

/** Whether a word of the language is ignored, as a name or in every form: such a word is in no count, list or practice. */
export function ignoredIn(language: string): Asked {
  const names = new Set(correctionsFor(language)?.names);
  const inEveryForm = ignoredInEveryForm(language);
  if (names.size === 0) return inEveryForm;
  return (word) => names.has(vocabulary.levelWord(language, word)) || inEveryForm(word);
}

/** Every word printed that `ignoredInEveryForm` holds for, as the page marks them: the ignored words and their forms. */
export function ignoredForms(language: string): Set<string> {
  const forms = new Set<string>();
  for (const word of notForMe(language)) {
    const levelWord = vocabulary.levelWord(language, word);
    for (const form of [word, levelWord, ...levelForms.formsOf(language, levelWord)]) forms.add(form);
  }
  return forms;
}

/** Ignore words with all their forms. */
export function ignoreInEveryForm(language: string, words: readonly string[]): void {
  setNotForMe(language, words.map((word) => vocabulary.levelWord(language, word)), true);
}

/** Stop ignoring words, whichever of their forms were ignored. Returns the words taken off the list, for an Undo. */
export function stopIgnoringForms(language: string, words: readonly string[]): string[] {
  const levelWords = new Set(words.map((word) => vocabulary.levelWord(language, word)));
  const kept = [...notForMe(language)].filter((word) => levelWords.has(vocabulary.levelWord(language, word)));
  setNotForMe(language, kept, false);
  return kept;
}
