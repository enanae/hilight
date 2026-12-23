/**
 * The open book's story (story RK3): where it starts and ends, and how far through it the reader is. Every place
 * percentage counts the story only (the bottom bar, Contents, Your books, the covers at a book's end), so that a title
 * page or a licence does not count. The story's first page is 0%, its last page 100%. Where it starts and ends is
 * found once per book (story-start.ts, story-end.ts) and the reader can correct both in "This book, as HiLight read it".
 */
import { computed, effect } from '@preact/signals';
import { findStoryEnd } from '../reader/story-end';
import { setStoryBoundsSource } from '../reader/story-blocks';
import { findStoryStart } from '../reader/story-start';
import type { Book } from '../types';
import { reader } from './book-reader';
import { asRead } from './book-as-read';
import { bookReading, readingOf, storyEdgesOf, updateReading, type StoryEdge } from './book-reading';
import type { StoryChars } from './contents';
import { language } from './state';
import { storyChars, storyShare } from './story-share';

export { charsAt, storyChars, storyShare } from './story-share';

// Example sentences come from the story only, between these edges (story-blocks.ts). Until they are kept with a book
// opened for the first time, the start it opened at stands in: Sort and a card's sentence can be asked for at once.
setStoryBoundsSource((book) => {
  const kept = storyEdgesOf(readingOf(book));
  if (kept) return kept;
  const opened = book === reader.book.peek() ? asRead.peek()?.start : null;
  return opened ? { start: { sectionIndex: opened.sectionIndex, textOffset: opened.textOffset, share: opened.share }, end: 'file' } : null;
});

/** Where the open book's story starts and ends: the reader's corrections, else what was found. */
export const storyEdges = computed<{ start: StoryEdge; end: StoryEdge } | null>(() => {
  void bookReading.value;
  return storyEdgesOf(readingOf(reader.book.value));
});

/** The open book's story in characters, once its sections are measured. */
export const openStory = computed<StoryChars | null>(() => {
  // Optional: a test's reader may have no measured text at all.
  const lengths = reader.sectionLengths?.value ?? null;
  return lengths ? storyChars(lengths, storyEdges.value) : null;
});

/** How far through the open book's story the reader is (0..1), or null while the sections are measured. */
export const storyProgress = computed<number | null>(() => {
  const progress = reader.progress?.value ?? null;
  const lengths = reader.sectionLengths?.value ?? null;
  const story = openStory.value;
  return progress === null || !lengths || !story ? null : storyShare(progress, lengths, story);
});

/**
 * The last section of the story, after which the book's end comes; null when the story runs to the end of the file
 * or its end is not known. A story that ends at the start of a section ends in the last section before it with text.
 */
export function storyLastSection(lengths: readonly number[] | null, edges: { end: StoryEdge } | null): number | null {
  const end = edges?.end;
  if (!end || end === 'file') return null;
  if (end.textOffset > 0) return end.sectionIndex;
  for (let i = end.sectionIndex - 1; i >= 0; i--) if (!lengths || (lengths[i] ?? 0) > 0) return i;
  return null;
}

/** Look for where a book's story starts and ends, once, and keep it with the book. */
async function findEdges(book: Book, lang: string): Promise<void> {
  const [start, end] = await Promise.all([findStoryStart(book, lang).catch(() => null), findStoryEnd(book).catch(() => null)]);
  if (reader.book.peek() !== book) return;
  const startEdge: StoryEdge = start ? { sectionIndex: start.sectionIndex, textOffset: start.textOffset, share: start.share } : 'file';
  updateReading(book, (entry) => ({ ...entry, found: { start: startEdge, end: end ?? 'file' } }));
}

/** Waits for the page to be shown, so that the first section of a book is not kept waiting. */
const FIND_AFTER_MS = 1500;

/** The open book's story edges are looked for once its text is measured, when it has none kept. */
export function watchStoryEdges(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = effect(() => {
    const book = reader.book.value;
    const measured = reader.sectionLengths.value !== null;
    clearTimeout(timer);
    if (!book || !measured || readingOf(book).found) return;
    const lang = language.peek();
    timer = setTimeout(() => void findEdges(book, lang), FIND_AFTER_MS);
  });
  return () => {
    clearTimeout(timer);
    stop();
  };
}
