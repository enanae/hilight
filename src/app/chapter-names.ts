/**
 * How the Vocabulary tab names a place in the book (stories VT3, VT6): by its chapter's number among the story's
 * chapters and its title, "Chapter 10 · La decisión", as Contents counts them.
 */
import type { TocItem } from '../types';

export interface ChapterName {
  number: number;
  title: string;
}

/**
 * A namer of sections: the chapter a section is in, among the top-level Contents entries given by their keys (the
 * story's chapters, see storyChapters; all top-level entries when null). Null before the first of them, and in a file
 * where more than one of them begins.
 */
export function chapterNamer(toc: readonly TocItem[], storyKeys: readonly string[] | null): (section: number) => ChapterName | null {
  const chapters = toc
    .map((item, i) => ({ item, key: String(i) }))
    .filter(({ item, key }) => item.location !== null && (storyKeys === null || storyKeys.includes(key)))
    .map(({ item }, i) => ({ number: i + 1, title: item.label.trim(), section: item.location!.sectionIndex }));
  // Where several chapters begin in one file (a collection of tales in one part), a place in that file cannot be told
  // apart from the next tale's without its position there: it gets no name rather than a wrong one.
  const startsIn = new Map<number, number>();
  for (const chapter of chapters) startsIn.set(chapter.section, (startsIn.get(chapter.section) ?? 0) + 1);
  return (section) => {
    if ((startsIn.get(section) ?? 0) > 1) return null;
    let found: ChapterName | null = null;
    for (const chapter of chapters) if (chapter.section <= section) found = { number: chapter.number, title: chapter.title };
    return found;
  };
}

/** "Chapter 10 · La decisión"; just "Chapter 10" for a chapter whose title is its number. */
export function chapterText(chapter: ChapterName): string {
  const plain = chapter.title === '' || chapter.title === String(chapter.number);
  return plain ? `Chapter ${chapter.number}` : `Chapter ${chapter.number} · ${chapter.title}`;
}

/** Where a day's reading went (story VT3): "Chapter 10 · La decisión", or "Chapters 5 to 9 · last read: Tom, el vendedor". */
export function dayChaptersText(from: ChapterName | null, to: ChapterName | null, last: ChapterName | null): string {
  if (!from || !to) return last ? chapterText(last) : '';
  if (from.number === to.number) return chapterText(to);
  const tail = last ? ` · last read: ${last.title || `chapter ${last.number}`}` : '';
  return `Chapters ${from.number} to ${to.number}${tail}`;
}
