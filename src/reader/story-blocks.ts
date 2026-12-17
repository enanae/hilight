/**
 * Which blocks of a book's text are the story itself, for every place that picks an example sentence from the book
 * (Sort's cards, a word's sentences, a phrase's places). A title page, a contents page, a licence after the end, or a
 * line that only repeats the book's title is not a sentence a reader learns from (design check, 17 Dec 2026: Sort showed
 * "Cuentos de Global Storybooks" as the sentence for "de").
 *
 * Where the story starts and ends is found once per book and can be corrected by the reader (story-range.ts). The app
 * tells this module how to ask for it (setStoryBoundsSource), so that the readers of the text here need not know about
 * the app's stored books.
 */
import type { Book } from '../types';
import type { StoryPlace } from './story-end';

/** Where a book's story starts and ends; 'file' where it starts or ends with the file. */
export interface StoryBounds {
  start: StoryPlace | 'file';
  end: StoryPlace | 'file';
}

let source: (book: Book) => StoryBounds | null = () => null;

/** How to ask where a book's story starts and ends (set by the app once). */
export function setStoryBoundsSource(boundsOf: (book: Book) => StoryBounds | null): void {
  source = boundsOf;
}

/** The text with spaces made single and trimmed, and in lower case, for comparing a line with the title. */
const plain = (text: string) => text.replace(/\s+/gu, ' ').trim().toLocaleLowerCase();

/**
 * For each block of one section, whether it is the story's own text: not before where the story starts, not at or after
 * where it ends, and not a line that is only the book's title. `lengths` are the blocks' lengths in the section's text,
 * when they differ from the blocks' own (lines joined into one block keep the length of the lines they came from).
 */
export function storyBlockFlags(book: Pick<Book, 'title'>, bounds: StoryBounds | null, sectionIndex: number, blocks: readonly string[], lengths: readonly number[] = blocks.map((b) => b.length)): boolean[] {
  const total = lengths.reduce((sum, n) => sum + n, 0);
  const title = book.title ? plain(book.title) : '';
  const start = bounds?.start ?? 'file';
  const end = bounds?.end ?? 'file';
  let offset = 0;
  return blocks.map((block, i) => {
    const from = offset;
    const to = (offset += lengths[i] ?? block.length);
    if (title && plain(block) === title) return false;
    if (start !== 'file') {
      if (sectionIndex < start.sectionIndex) return false;
      // A block that ends before the start, in the start's own section (its heading, an epigraph), is not the story.
      if (sectionIndex === start.sectionIndex && to <= start.share * total) return false;
    }
    if (end !== 'file') {
      if (sectionIndex > end.sectionIndex) return false;
      if (sectionIndex === end.sectionIndex && from >= end.share * total) return false;
    }
    return true;
  });
}

/** For each block of one section of `book`, whether it is the story's own text (see storyBlockFlags). */
export function storyBlocksOf(book: Book, sectionIndex: number, blocks: readonly string[], lengths?: readonly number[]): boolean[] {
  return storyBlockFlags(book, source(book), sectionIndex, blocks, lengths);
}
