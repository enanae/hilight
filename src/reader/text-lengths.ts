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

/** The characters of text before each section, and the book's total. */
export function offsets(lengths: readonly number[]): { before: number[]; total: number } {
  const before: number[] = [];
  let total = 0;
  for (const n of lengths) {
    before.push(total);
    total += n;
  }
  return { before, total };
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
 * The open book's section lengths: taken from the store, or measured in the background and kept there. `found` gets
 * them, and says whether it took them: lengths of a book no longer open are not kept.
 */
export function createTextLengths(store: TextLengthStore | undefined, found: (book: Book, lengths: number[]) => boolean) {
  /** The measuring in progress. */
  let measuring: AbortController | null = null;
  return {
    measure(book: Book): void {
      const saved = store?.load(book);
      if (saved) return void found(book, saved);
      const controller = new AbortController();
      measuring = controller;
      void measureSections(book, controller.signal).then((lengths) => {
        if (measuring === controller) measuring = null;
        if (lengths && found(book, lengths)) store?.save(book, lengths);
      });
    },
    stop(): void {
      measuring?.abort();
      measuring = null;
    },
    /** Whether lengths are being measured. */
    measuring: () => measuring !== null,
  };
}
