/**
 * The open book's story (story RK3): where it starts and ends, and how far through it the reader is. Every place
 * percentage counts the story only (the bottom bar, Contents, Your books, the covers at a book's end), so that a title
 * page or a licence does not count. The story's first page is 0%, its last page 100%. Where it starts and ends is
 * found once per book (story-start.ts, story-end.ts) and the reader can correct both in "This book, as HiLight read it".
 */
import { computed, effect } from '@preact/signals';
import { findStoryEnd, type StoryPlace } from '../reader/story-end';
import { findStoryStart } from '../reader/story-start';
import type { Book } from '../types';
import { reader } from './actions';
import { bookReading, readingOf, updateReading, type StoryEdge } from './book-reading';
import { offsets, type StoryChars } from './contents';
import { language } from './state';

/** Where the open book's story starts and ends: the reader's corrections, else what was found. */
export const storyEdges = computed<{ start: StoryEdge; end: StoryEdge } | null>(() => {
  void bookReading.value;
  const entry = readingOf(reader.book.value);
  const start = entry.start ?? entry.found?.start;
  const end = entry.end ?? entry.found?.end;
  return start && end ? { start, end } : null;
});

/** A place as characters from the book's start (contents.ts, offsets). */
export function charsAt(lengths: readonly number[], place: Pick<StoryPlace, 'sectionIndex' | 'share'>): number {
  const { before, total } = offsets(lengths);
  return Math.min(total, (before[place.sectionIndex] ?? total) + place.share * (lengths[place.sectionIndex] ?? 0));
}

/** Where the story starts and ends in characters from the book's start; the whole file while not known. */
export function storyChars(lengths: readonly number[], edges: { start: StoryEdge; end: StoryEdge } | null): StoryChars {
  const { total } = offsets(lengths);
  const start = !edges || edges.start === 'file' ? 0 : charsAt(lengths, edges.start);
  const end = !edges || edges.end === 'file' ? total : charsAt(lengths, edges.end);
  return end > start ? { start, end } : { start: 0, end: total };
}

/** The open book's story in characters, once its sections are measured. */
export const openStory = computed<StoryChars | null>(() => {
  // Optional: a test's reader may have no measured text at all.
  const lengths = reader.sectionLengths?.value ?? null;
  return lengths ? storyChars(lengths, storyEdges.value) : null;
});

/** How far through the story a place in the book is (0..1 of the book's text), 0 before its start and 1 past its end. */
export function storyShare(progress: number, lengths: readonly number[], story: StoryChars): number {
  const at = progress * offsets(lengths).total;
  return Math.min(1, Math.max(0, (at - story.start) / Math.max(1, story.end - story.start)));
}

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
