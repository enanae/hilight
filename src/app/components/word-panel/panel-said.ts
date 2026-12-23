/** What the word panel and a phrase's sheet say to a screen reader, and at a chapter's edge. */
import type { LookupResult } from '../../../types';
import { reader } from '../../book-reader';
import { stopAtKnown, wordModeNote, type WordModeNote } from '../../word-mode';
import { popupUndo } from '../../popup-undo';
import { sectionNoun } from '../../../reader/reader';
import { sheetSaid } from '../../announce';
import { limitText } from '../PhraseSheet';
import { lookupFailedText, NO_DEFINITION } from './LookupFailed';
import type { Phrase } from '../../../phrases/selection';

/** What the header says at a chapter's edge (story Q11): "End of chapter II". */
export function edgeText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  const label = reader.partLabel.value;
  // A short label is a number ("II", "3"); a chapter's title is too long for the header's end.
  const which = label && label.length <= 6 ? `${noun} ${label}` : `this ${noun}`;
  switch (note) {
    case 'first':
      return `Start of ${which}`;
    case 'book-start':
      return 'Start of the book';
  }
}

/** What the popup says at the end of a chapter or of the book (word-mode.ts). */
function stepText(note: WordModeNote): string {
  const noun = sectionNoun(reader.book.value);
  switch (note) {
    case 'first':
      return `Start of this ${noun}. Press Previous again to go back to the previous ${noun}.`;
    case 'book-start':
      return stopAtKnown.value ? 'This is the first word in this book.' : 'There are no more words to mark before this one in this book.';
  }
}

const SLOW_MESSAGE = 'HiLight is still waiting for the dictionary.';

/** Short, and unlike any text shown, so the popup's own message is read where it stands. */
function lookupOutcome(result: LookupResult): string {
  if (result.ok) return 'Definition loaded.';
  return result.reason === 'not-found' ? NO_DEFINITION : lookupFailedText(result.reason);
}

/** What a word's sheet says: the step at a chapter's edge, the undo offer, else how the lookup ended. */
export function wordSaid(result: LookupResult | null, slow: boolean): string | null {
  const offer = popupUndo.value;
  return wordModeNote.value ? stepText(wordModeNote.value) : offer && !offer.quiet ? offer.message : result ? lookupOutcome(result) : slow ? SLOW_MESSAGE : null;
}

/** What a phrase's sheet says: the step at a chapter's edge, the undo offer (unless the level it follows was said already), the translation's progress, why the phrase was cut short. */
export function phraseSaid(phrase: Phrase): string | null {
  const offer = popupUndo.value;
  const step = !phrase.saved && wordModeNote.value ? stepText(wordModeNote.value) : null;
  return step ?? (offer && !offer.quiet ? offer.message : null) ?? (sheetSaid.value || null) ?? (phrase.limit ? limitText(phrase.limit) : null);
}
