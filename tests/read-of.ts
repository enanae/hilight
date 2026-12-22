/** A book's read (src/vocab/book-read.ts) from the text of its sections, for tests of what is asked of it. */
import { BookRead, type SectionRead } from '../src/vocab/book-read';

export function readOf(sections: readonly (readonly string[])[], language: string): BookRead {
  const read = new BookRead(language);
  for (const blocks of sections) {
    const section = read.startSection();
    for (const block of blocks) section.add(block);
    section.end();
  }
  return read;
}

/** The section's words that get a level, in reading order. */
export function countedIn(section: SectionRead): string[] {
  const words: string[] = [];
  section.eachCounted((word) => words.push(word));
  return words;
}
