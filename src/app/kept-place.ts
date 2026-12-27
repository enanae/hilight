/**
 * The place a jump left (Contents, or Open in book on a word's page), kept until the reader reads on for a page where
 * they landed, goes back, or opens another book (src/app/back-to-place.ts, story D2). Until then it is the reader's
 * place on every screen, and how much is read is counted to it (src/app/reader-place.ts). Apart from back-to-place,
 * which is loaded when first used, so that saving the reading place can read it without loading it.
 *
 * What the book opens at next time is another question. After a look (Open in book on a word's page) it is the place
 * left, so that a look at another sentence does not move the bookmark (R21, graham-7). After a jump chosen in Contents
 * it is where they landed, as they mean to read there, and the place left is stored with it (src/app/reading-place.ts).
 */
import { signal } from '@preact/signals';
import type { ReadingPlace } from '../reader/reader';

export interface KeptPlace {
  place: ReadingPlace;
  /** The Contents entry the reader was in ("La casa del río"), or null when the book's contents name none there. */
  label: string | null;
  /** That entry's path in the contents (child indices from the top), or null when the contents name none there. */
  path?: number[] | null;
  /** How far into that entry, from 0 to 1, or null when its length is not known (an entry sharing a file). */
  done: number | null;
  /** How far through the book's text, from 0 to 1 (Reader.progress), for the desktop Contents column (W4). */
  progress?: number | null;
  /** The reader went to look at a sentence (Open in book), not to read there: the bookmark stays at `place`. */
  onlyLooking?: boolean;
}

/** The place kept by the last jump, until it is let go. */
export const keptPlace = signal<KeptPlace | null>(null);
