/**
 * How much text each spine section holds, so that the percentage through a
 * book counts text, not files: twenty files of title pages before chapter 1
 * hold almost no text.
 */
import type { Book } from '../types';

/** Where the lengths of a book's sections are kept between visits (see Reader's textLengths option). */
export interface TextLengthStore {
  /** The book's lengths as saved, or null; a list whose length is not the book's section count is ignored. */
  load(book: Book): number[] | null;
  save(book: Book, lengths: number[]): void;
}

/** Let the browser paint and handle input between files. */
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * The number of characters of text in each section, one file at a time; a
 * section that fails to load counts 0. Null when cancelled.
 */
export async function measureSections(book: Book, signal: AbortSignal): Promise<number[] | null> {
  const lengths: number[] = [];
  for (let i = 0; i < book.sectionCount; i++) {
    if (signal.aborted) return null;
    const blocks = await book.textBlocks(i).catch(() => []);
    lengths.push(blocks.reduce((n, block) => n + block.length, 0));
    await nextTask();
  }
  return signal.aborted ? null : lengths;
}

/**
 * The share of the book's text before a place: the text of the sections
 * before it plus the scrolled fraction of its own. Null when the book has no
 * text at all (only pictures).
 */
export function textProgress(lengths: readonly number[], sectionIndex: number, fraction: number): number | null {
  let before = 0;
  let total = 0;
  lengths.forEach((n, i) => {
    total += n;
    if (i < sectionIndex) before += n;
  });
  if (total === 0) return null;
  return Math.min(1, (before + fraction * (lengths[sectionIndex] ?? 0)) / total);
}

/**
 * The sections a reader counts as the book's parts: those that hold text, so
 * that a cover or a picture page before chapter 1 is not "part 1". All
 * sections while the lengths are unknown, or when none holds text.
 */
export function textSections(lengths: readonly number[] | null, sectionCount: number): number[] {
  const all = Array.from({ length: sectionCount }, (_, i) => i);
  if (!lengths || lengths.length !== sectionCount) return all;
  const withText = all.filter((i) => (lengths[i] ?? 0) > 0);
  return withText.length > 0 ? withText : all;
}

/** Which of `parts` (see textSections) a section belongs to, from 0: the last part at or before it, else the first. */
export function partIndexOf(parts: readonly number[], sectionIndex: number): number {
  let index = 0;
  parts.forEach((section, i) => {
    if (section <= sectionIndex) index = i;
  });
  return index;
}
