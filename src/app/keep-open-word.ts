/** Splitting the page's words anew while a word's definition is open. */
import { definition } from './state';
import { reader } from './book-reader';
import { defineWord } from './open-word';
import { markPressed, pressedWord, wordPieces } from './pressed-word';
import { placeOf, spanAt } from './word-place';

/**
 * Split the words anew without losing the word whose definition is open: its
 * span is replaced, so the popup is pointed at the new one (Next and Previous
 * step from it), and looks the word up again when the split changed it.
 */
export function keepOpenWordThrough(split: () => void): void {
  const was = pressedWord();
  const open = was && definition.value ? placeOf(was.span) : null;
  const before = open ? was!.span : null;
  split();
  if (!open) return;
  // The open word is near the screen, so its block is split again at once; only a word whose block is still waiting
  // has the rest of the section split now, in one go.
  let span = spanAt(open);
  if (!span || (span === before && reader.marking.peek())) {
    reader.finishMarking();
    span = spanAt(open);
  }
  // The open word's block was split as before and kept: the panel stays as it is, a phrase opened from it included
  // (Ane, 14 Dec 2026: Show the whole phrase was undone by the word opening again).
  if (!span || span === before) return;
  if (span.dataset.word === definition.value?.word) markPressed({ span, pieces: wordPieces(span) });
  else defineWord(span);
}
