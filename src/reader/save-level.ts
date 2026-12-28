/** Saves the level a reader gives a word on the page: under which word it is saved, and how that word is shown in lists. */
import { opensSentence } from '../dictionary/casing';
import { mayLookAhead, printedAt, textBefore } from '../dictionary/fetch-ahead-page';
import { lookupWord } from '../dictionary/lookup';
import { needsLanguagePack } from '../languages/words';
import { forms } from '../phrases/forms';
import type { Level } from '../types';
import { rememberNounCapital, rememberShownForm } from '../vocab/shown-forms';
import type { Vocabulary } from '../vocab/vocabulary';
import { capitalisesNouns } from '../languages/writing';

export async function saveLevelOf(span: HTMLElement, level: Level, language: string, vocabulary: Pick<Vocabulary, 'set'>): Promise<void> {
  const word = wordToSave(span, language);
  if (!word) return;
  // An Arabic word is saved without its vowel marks: the word list shows it as first met (src/vocab/shown-forms.ts).
  if (level !== 0 && span.textContent) rememberShownForm(language, word, span.textContent);
  // A German noun is saved in lower case and shown with its capital, as printed inside a sentence (R21, daniel-4).
  if (level !== 0 && span.textContent && capitalisesNouns(language) && !opensSentence(textBefore(span))) rememberNounCapital(language, word, span.textContent);
  await vocabulary.set(language, [{ word, level }]);
  learnDictionaryForm(span, word, language);
}

/**
 * A marked word that no table of word forms has is looked up at once, unless the reader's settings or connection say no.
 * Learnt only at a later visit, its dictionary form joined its level with that of the word's other forms then, and a
 * word showed another level than the reader had left it at (28 Dec 2026).
 */
function learnDictionaryForm(span: HTMLElement, word: string, language: string): void {
  if (needsLanguagePack(language) || !forms.settled(language) || forms.known(language, word) || !mayLookAhead()) return;
  const as = printedAt(span);
  void lookupWord(language, word, { background: true, ...(as && { printed: as.text, opening: as.opening, before: as.before }) }).catch(() => {});
}

/**
 * The word the panel chose for the span, while it is in focus (src/app/context-word.ts), else its own. A spelling now
 * read as the word it follows (keepReadingOf, run first) is saved under its own key, which leads there: the followed
 * word's spelling alone may lead on to another word ("pedido", alone usually pedir's).
 */
function wordToSave(span: HTMLElement, language: string): string | undefined {
  const printed = span.dataset.word;
  const follows = span.dataset.follows;
  return printed !== undefined && follows !== undefined && forms.readingOf(language, printed) === follows ? printed : (follows ?? printed);
}
