/** Where the reader is in the open book, saved as they read and written again when it could not be stored. */
import { untracked } from '@preact/signals';
import { blockOf } from '../text/blocks';
import type { Book } from '../types';
import { saveBookPosition } from '../vocab/db';
import { editionOfBook } from './edition-places';
import { placeText } from './editions';
import { openStory, storyProgress, storyShare } from './story-range';
import { textProgress } from '../reader/text-lengths';
import { keptPlace } from './kept-place';
import { onRetrySaving, saveFailed, storedOnce } from '../storage';
import { shelfIdOf } from './shelf';
import { bookKey, rememberPosition } from './state';
import { reader } from './book-reader';
import type { ReadingPlace } from '../reader/reader';

/** Remember where the reader is, for restoreLastBook() and the shelf, and per book for opening it again (see openBookFile). */
export function saveReadingPosition(): void {
  const book = reader.book.value;
  if (!book) return;
  // While a section loads, the scroll position is the previous section's: saved once it is shown.
  if (reader.busy.value) {
    const stop = reader.busy.subscribe((busy) => {
      if (busy) return;
      stop();
      if (reader.book.value === book) saveReadingPosition();
    });
    return;
  }
  storePlace(book, reader.position(), true);
}

/**
 * As saveReadingPosition, for a reader who leaves the book. A chapter chosen in Contents, or the next one, may still be
 * loading: it is the place they go on from, and closing the book stops the loading that saveReadingPosition waits for.
 */
export function savePlaceOnLeaving(): void {
  const book = reader.book.value;
  const headed = book ? reader.headedFor() : null;
  if (book && headed) storePlace(book, headed, false);
  saveReadingPosition();
}

/** Store a place in the open book. `shown`: it is the one on screen, so the text there is kept with it. */
function storePlace(book: Book, at: ReadingPlace, shown: boolean): void {
  // After a look the reader has not read on from (Open in book), the place left stays the saved one (R21, graham-7).
  const kept = keptPlace.peek()?.onlyLooking ? keptPlace.peek() : null;
  const position = kept?.place ?? at;
  // How far, counted by the text now (reader.ts, textFraction): the bar's figure may still be the one counted by the
  // scroll while the section's words were being found, when the reader has not scrolled since (R23 nina-10).
  const lengths = reader.sectionLengths?.peek() ?? null;
  const fresh = !kept && lengths && reader.placeInSection ? textProgress(lengths, position.sectionIndex, shown ? reader.placeInSection() : position.scrollFraction) : null;
  const progress = kept ? (kept.progress ?? null) : (fresh ?? reader.progress.value);
  const story = kept ? null : fresh !== null && openStory.peek() ? storyShare(fresh, lengths!, openStory.peek()!) : storyProgress.peek();
  // On the shelf's copy of this very file: none yet while the book just opened is being kept (R22, graham-1).
  const shelfId = untracked(() => shelfIdOf(book));
  if (shelfId !== null) {
    placeWaiting = { book, write: () => saveBookPosition(position.sectionIndex, position.scrollFraction, progress, story, position.textOffset, shelfId) };
    void writePlace();
  }
  const key = bookKey(book);
  if (key) rememberPosition(key, position, { edition: editionOfBook(book), ...(kept || !shown ? {} : textOnScreen()) });
}

/** The text at the top of the screen and its chapter, kept with the place to find it in another edition (R22, graham-1). */
function textOnScreen(): { sentence?: string; chapter?: string } {
  // Optional: the tests' stand-ins for the reader may not have them.
  const first = reader.firstWordOnScreen?.() ?? null;
  const chapter = reader.partLabel?.peek()?.trim() || undefined;
  if (!first) return chapter ? { chapter } : {};
  const range = first.ownerDocument.createRange();
  range.setStartBefore(first);
  range.setEndAfter(blockOf(first));
  const sentence = placeText(range.toString()) || undefined;
  return { ...(sentence && { sentence }), ...(chapter && { chapter }) };
}

/** The open book's place, until it is stored: a place that could not be stored is written again once there is room (R22 mats-1). */
let placeWaiting: { book: Book; write: () => Promise<void> } | null = null;

/** Store the waiting place; true when nothing waits any more. */
async function writePlace(): Promise<boolean> {
  const waiting = placeWaiting;
  if (!waiting) return true;
  // Another book is open now: its own place is written as it is read.
  if (reader.book.peek() !== waiting.book) {
    placeWaiting = null;
    return true;
  }
  try {
    await waiting.write();
  } catch (error) {
    saveFailed('place', error);
    return false;
  }
  if (placeWaiting === waiting) placeWaiting = null;
  storedOnce();
  return true;
}
onRetrySaving(writePlace);
