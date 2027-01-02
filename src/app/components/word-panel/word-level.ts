/** Whether the word in focus takes a level, and why not. */
import { isVocabularySpan } from '../../../reader/highlighter';
import { pressedWordSpan } from '../../pressed-word';
import { ignoredInFocus } from '../../ignored-here';

/** Whether the word in focus takes a level, as an ignored word does too (it is then counted again): not a grammar word, and still on the page. */
export function wordMarks(word: string): boolean {
  const span = pressedWordSpan();
  return span !== null && span.dataset.word === word && (isVocabularySpan(span) || ignoredInFocus() !== null);
}

/**
 * Why the word in focus takes no level, said in the level row's place so the row is not an empty gap: a name, or a
 * grammar word such as Japanese を. Null when it takes one, or is no longer on the page.
 */
export function whyNoLevel(word: string): string | null {
  const span = pressedWordSpan();
  if (span === null || span.dataset.word !== word) return null;
  if (span.dataset.name !== undefined) return 'Names don’t get a level.';
  if (span.dataset.grammar !== undefined) return 'Grammar words like this don’t get a level, so they never count as new words.';
  if (span.dataset.skip !== undefined) return 'This doesn’t get a level, so it never counts as a new word.';
  return null;
}
