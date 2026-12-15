/**
 * Books from Project Gutenberg, in any of its files (plain text, Kindle, PDF), start with a notice (the licence, the
 * release date, "*** START OF THE PROJECT GUTENBERG EBOOK … ***") and end with the full licence. An epub from
 * Gutenberg marks them, and HiLight opens it past them; a book made from another kind of file is cut at the same
 * lines instead, so that the reader starts on the book's own first page and does not meet pages of licence.
 */
import type { DraftBook, DraftChapter } from './book-file';

/** The line that ends Gutenberg's opening notice. */
const START = /\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG E-?BOOK[^*]*\*{3}/iu;
/** The line that starts Gutenberg's closing licence. */
const END = /\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG E-?BOOK|(?:^|\s)End of (?:the )?Project Gutenberg/iu;
/** The volunteers' credit right after the opening line: part of the notice, not of the book. */
const CREDIT = /^(?:Produced by|This (?:e-?book|file) was produced|E-?text prepared by)\b/iu;

/** The book without Gutenberg's opening notice and closing licence; a book without them is returned as it is. */
export function withoutGutenbergNotice(draft: DraftBook): DraftBook {
  const all = draft.chapters.flatMap((chapter, c) => chapter.paragraphs.map((text, p) => ({ text, c, p })));
  const start = all.findIndex((para) => START.test(para.text));
  const end = all.findIndex((para, i) => i > start && END.test(para.text));
  if (start === -1 && end === -1) return draft;
  const chapters: DraftChapter[] = draft.chapters.map((chapter) => ({ ...chapter, paragraphs: [] }));
  all.forEach((para, i) => {
    if (start !== -1 && i < start) return;
    if (end !== -1 && i >= end) {
      // Text before the closing line in the same paragraph is still the book's.
      if (i === end) {
        const kept = para.text.slice(0, para.text.search(END)).trim();
        if (kept) chapters[para.c]!.paragraphs.push(kept);
      }
      return;
    }
    // The book's text that follows the opening line in the same paragraph stays.
    const text = i === start ? para.text.slice(para.text.search(START)).replace(START, '').trim() : para.text;
    if (start !== -1 && i <= start + 1 && CREDIT.test(text)) return;
    if (text) chapters[para.c]!.paragraphs.push(text);
  });
  return { ...draft, chapters: chapters.filter((chapter) => chapter.paragraphs.length > 0) };
}
