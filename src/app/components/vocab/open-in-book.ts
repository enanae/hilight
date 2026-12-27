/** "Open in book" from a word's sentences in Vocabulary: the book at that sentence, the place left kept. */
import type { Book } from '../../../types';
import type { ShelfBook } from '../../../vocab/db';
import type { Occurrence } from '../../../vocab/occurrences';

/** What Open in book needs of a sentence: its section, and which word of it to show (a word's, or a phrase's first). */
export type Place = Pick<Occurrence, 'sectionIndex' | 'word' | 'nth'>;
import { openShelfBook } from '../../open-book';
import { reader } from '../../book-reader';
import type { ChapterName } from '../../chapter-names';
import { panel } from '../../state';
import { leaveCard } from '../../word-in-vocabulary';
import { wideScreen } from '../frame/frame-place';
import type { ShelfRead } from './use-shelf-book';

/** Where Vocabulary covers the book it closes, to show the sentence (a phone held on its side too). */
function uncoverBook(): void {
  leaveCard();
  if (!wideScreen()) panel.value = null;
}

type ChapterOf = ((section: number) => ChapterName | null) | null;

/**
 * Go to the sentence: in the open book, or with no book open in the book of the sentences (`shelfRead`), opened at its
 * own place first. `chapterOf` names the chapter for Back to my place.
 */
export function openInBook(occurrence: Place, book: Book | null, shelfRead: ShelfRead | null, chapterOf: ChapterOf): void {
  if (!book && shelfRead) return void readInShelfBook(shelfRead.entry, occurrence, chapterOf);
  uncoverBook();
  // The place left is kept, with Back to my place, as a jump from Contents keeps it (R19: it was lost).
  const name = chapterOf?.(occurrence.sectionIndex)?.title ?? null;
  // Loaded when used: back-to-place watches the reader from the moment it loads.
  void import('../../back-to-place').then(({ goKeepingPlace }) => goKeepingPlace(() => reveal(occurrence), name));
}

/** Open in book with no book open: the book of the sentences opens, at its own place, then goes to the sentence. */
async function readInShelfBook(entry: ShelfBook, occurrence: Place, chapterOf: ChapterOf): Promise<void> {
  uncoverBook();
  await openShelfBook(entry);
  if (!reader.book.peek()) return;
  const { goKeepingPlace } = await import('../../back-to-place');
  await goKeepingPlace(() => reveal(occurrence), chapterOf?.(occurrence.sectionIndex)?.title ?? null);
}

function reveal(occurrence: Place) {
  return reader.revealWord({ sectionIndex: occurrence.sectionIndex, word: occurrence.word, nth: occurrence.nth });
}
