/** The word whose panel is open, when the reader ignores it, and the sentence that says what that does. */
import { alsoInLowerCase } from '../text/book-names';
import { keepsCase } from '../text/corrections';
import { normalizeWord } from '../text/normalize-word';
import { ignoredInEveryForm } from '../vocab/ignored-words';
import { isIgnoredHere } from './corrections';
import { definition, language, languageName } from './state';

/** An ignored word as printed, and its key in the vocabulary. */
interface IgnoredWord {
  printed: string;
  key: string;
}

/** The word in focus if it is ignored, as a name or in every form; else null. */
export function ignoredInFocus(): IgnoredWord | null {
  const popup = definition.value;
  if (!popup?.context) return null;
  const { word: key } = popup;
  const printed = popup.context.printed.trim();
  return isIgnoredHere(language.value, printed, key) ? { printed, key } : null;
}

/** Whether the word is ignored as a name only: "Rosa", while "rosa" stays a word. */
export function ignoredAsName({ printed, key }: IgnoredWord): boolean {
  return keepsCase(printed) && !ignoredInEveryForm(language.value)(key);
}

/** A piece of a sentence: text of the app, or a word of the book. */
export type SentencePiece = string | { word: string };

/**
 * What ignoring the word does, for the panel and for a screen reader. In the first seconds of a book, before it has been
 * read through, the sentence about the word in lower case is left out, and not added while the panel is open: a line
 * that came later would change the panel's height under the reader's hand.
 */
export function whatIgnoringDoes(ignored: IgnoredWord): SentencePiece[] {
  const lang = language.value;
  const { printed } = ignored;
  const does = `is not counted in any of your ${languageName(lang)} books, and not shown in Practice.`;
  if (!ignoredAsName(ignored)) return [`${/\s/u.test(printed) ? 'This phrase' : 'This word'} ${does}`];
  const name = ['The name ', { word: printed }, ` ${does}`];
  const lowerCase = normalizeWord(printed, lang);
  const wordStays = alsoInLowerCase(lang, printed) && !ignoredInEveryForm(lang)(lowerCase);
  return wordStays ? [...name, ' The word ', { word: lowerCase }, ' is still counted.'] : name;
}
