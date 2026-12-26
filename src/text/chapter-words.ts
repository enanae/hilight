/**
 * The words books head their chapters and parts with, in every language HiLight reads and a few more, as the pieces of a
 * regular expression. The import of a text file, the place a book opens at, the list of chapters and finding a chapter
 * in another edition read headings with them, before the book's language is sure. They are in the descriptions of the
 * languages (`writing.headingWords`).
 */
import { DESCRIBED } from '../languages/all';
import type { HeadingWords } from '../languages/shape';

const wordsFor = (kind: keyof HeadingWords): string => {
  const words = DESCRIBED.flatMap(({ writing }) => (typeof writing?.headingWords === 'object' ? writing.headingWords[kind] : []));
  return [...new Set(words)].join('|');
};

/** "Chapter": any word may follow ("Chapter One"). */
export const CHAPTER_WORDS = wordsFor('chapter');

/** "Part" and "book": a number must follow. */
export const PART_WORDS = wordsFor('part');
