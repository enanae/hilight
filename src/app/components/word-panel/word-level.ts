/** Whether the word in focus takes a level, and why not. */
import { isVocabularySpan } from '../../../reader/highlighter';
import { pressedWordSpan } from '../../pressed-word';
import { language } from '../../state';
import { storedName } from '../../corrections';
import { isNotForMe } from '../../../vocab/not-for-me';

/** Whether the word in focus takes a level: not a name or a grammar word, and still on the page. */
export function wordMarks(word: string): boolean {
  const span = pressedWordSpan();
  return span !== null && span.dataset.word === word && isVocabularySpan(span);
}

/**
 * Why the word in focus takes no level, said in the level row's place so the row is not an empty gap: a name, or a
 * grammar word such as Japanese を. Null when it takes one, or is no longer on the page.
 */
export function whyNoLevel(word: string): string | null {
  const span = pressedWordSpan();
  if (span === null || span.dataset.word !== word) return null;
  // A word the reader ignored is kept as a name (corrections.ts) or set aside (not-for-me.ts): Stop ignoring stands beside this.
  if (ignoredHere(word)) return 'You ignored this word, so it has no level.';
  if (span.dataset.name !== undefined) return 'Names don’t get a level.';
  if (span.dataset.grammar !== undefined) return 'Grammar words like this don’t get a level, so they never count as new words.';
  if (span.dataset.skip !== undefined) return 'This doesn’t get a level, so it never counts as a new word.';
  return null;
}

/** Whether the reader ignored the word pressed (a name they set aside, or a word from another language). */
export function ignoredHere(word: string): boolean {
  const span = pressedWordSpan();
  if (span === null || span.dataset.word !== word) return false;
  return storedName(language.value, span.textContent ?? word, word) !== null || isNotForMe(language.value, word);
}
