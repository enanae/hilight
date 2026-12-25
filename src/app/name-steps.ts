/**
 * Where Next and Previous leave a guessed name of several words from ("Rubeus Hagrid", name-guess.ts). None of its
 * words has a definition, so the card shows the whole name for each of them, and a step from one to the next changed
 * nothing on the card: the press seemed to have done nothing (25 Dec 2026). A step now goes past the words whose card
 * would look exactly the same. A word of the name with a definition of its own, or one not looked up yet, is a stop as
 * any other word (Ane, 18 Dec: Next goes word by word inside phrases), and each word can still be opened by a tap.
 */
import { fetchAheadKey } from '../dictionary/fetch-ahead-page';
import { missedLately, rememberMissed } from '../dictionary/missed-words';
import { blockWordsAt } from './block-words';
import { guessName } from './name-guess';

const keyOf = (span: HTMLElement, language: string): string => fetchAheadKey(language, span.dataset.lookup ?? span.dataset.word ?? '');
const hasNoDefinition = (span: HTMLElement, language: string): boolean => missedLately(keyOf(span, language));

/** Remember that a word the reader opened has no definition, as for the words looked up ahead, so that a step can pass it. */
export function noteNoDefinition(span: HTMLElement, language: string): void {
  if (!hasNoDefinition(span, language)) rememberMissed(keyOf(span, language));
}

/** The last word in direction `dir` whose card looks the same as that of `from`, a word with no definition: `from` itself when it is in no such name. */
export function pastSameNameCards(from: HTMLElement, dir: 1 | -1, language: string): HTMLElement {
  const name = guessName(from, language, false);
  const block = name?.kind === 'run' ? blockWordsAt(from.firstChild) : null;
  if (name?.kind !== 'run' || !block) return from;
  const end = block.indexOf(dir === 1 ? name.last : name.first);
  let at = block.indexOf(from);
  while (at !== end && hasNoDefinition(block.words[at + dir]!.spans[0]!, language)) at += dir;
  return block.words[at]!.spans[0]!;
}
