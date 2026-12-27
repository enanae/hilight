/**
 * How far through a book's story a place is (story RK3), worked out from the place, the book's measured text and where
 * its story starts and ends. The one way it is counted: the open book's bottom bar and shelf (story-range.ts) and the
 * start page's books (shelf.ts) all come here, so that they say the same number and it never goes down while the
 * reader reads on.
 */
import { offsets, textProgress } from '../reader/text-lengths';
import type { StoryEdge } from './book-reading';
import type { StoryChars } from './contents';
import type { StoryPlace } from '../reader/story-end';

export type StoryEdges = { start: StoryEdge; end: StoryEdge };

/** A place as characters from the book's start (text-lengths.ts, offsets). */
export function charsAt(lengths: readonly number[], place: Pick<StoryPlace, 'sectionIndex' | 'share'>): number {
  const { before, total } = offsets(lengths);
  return Math.min(total, (before[place.sectionIndex] ?? total) + place.share * (lengths[place.sectionIndex] ?? 0));
}

/** Where the story starts and ends in characters from the book's start; the whole file while not known. */
export function storyChars(lengths: readonly number[], edges: StoryEdges | null): StoryChars {
  const { total } = offsets(lengths);
  const start = !edges || edges.start === 'file' ? 0 : charsAt(lengths, edges.start);
  const end = !edges || edges.end === 'file' ? total : charsAt(lengths, edges.end);
  return end > start ? { start, end } : { start: 0, end: total };
}

/** How far through the story a place in the book is (0..1 of the book's text), 0 before its start and 1 past its end. */
export function storyShare(progress: number, lengths: readonly number[], story: StoryChars): number {
  const at = progress * offsets(lengths).total;
  return Math.min(1, Math.max(0, (at - story.start) / Math.max(1, story.end - story.start)));
}

/** How far through the story a place (a section and the fraction scrolled through it) is; null for a book with no text. */
export function placeShare(lengths: readonly number[], sectionIndex: number, fraction: number, edges: StoryEdges | null): number | null {
  const progress = textProgress(lengths, sectionIndex, fraction);
  return progress === null ? null : storyShare(progress, lengths, storyChars(lengths, edges));
}

/**
 * How far into a book's story a place is (0..1), for a place given as a share of the whole book's text and each
 * section's start as such a share, ending with 1 (findOccurrences' sectionStarts): the word page's "18% of the way into
 * the book" then counts the story only, as "% read" and the bottom bar do (rule 2).
 */
export function storyShareAt(at: number, sectionStarts: readonly number[], edges: StoryEdges | null): number {
  // In millionths of the book, as storyShare counts characters.
  const lengths = sectionStarts.slice(1).map((end, i) => (end - sectionStarts[i]!) * 1_000_000);
  return storyShare(at, lengths, storyChars(lengths, edges));
}
