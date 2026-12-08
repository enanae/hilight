/**
 * How the Vocabulary tab names a place in the book (stories VT3, VT6): by its chapter's number among the story's
 * chapters and its title, "Chapter 10 · La decisión", as Contents counts them.
 */
import { bookChapters, entryAtKey, unmeasured } from './book-chapters';
import type { TocItem } from '../types';

export interface ChapterName {
  number: number;
  title: string;
}

/**
 * A namer of sections: the chapter a section is in, among the book's chapters given by their keys (see bookChapters;
 * worked out from the sections alone when null, before the book's text is measured). Null before the first of them,
 * and in a file where more than one of them begins.
 */
export function chapterNamer(toc: readonly TocItem[], chapterKeys: readonly string[] | null): (section: number) => ChapterName | null {
  const keys = chapterKeys ?? (({ lengths, story }) => bookChapters(toc, lengths, story))(unmeasured(toc));
  const chapters = keys
    .map((key) => entryAtKey(toc, key))
    .filter((item): item is TocItem => item?.location != null)
    .map((item, i) => ({ number: i + 1, title: item.label.trim(), section: item.location!.sectionIndex }));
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
  const title = titleWithoutNumber(chapter);
  return title === '' ? `Chapter ${chapter.number}` : `Chapter ${chapter.number} · ${title}`;
}

/** A chapter's title without its own number in front, as many books give it ("1 El niño que vivió", "3. Le départ"). */
export function titleWithoutNumber(chapter: ChapterName): string {
  const number = String(chapter.number);
  if (!chapter.title.startsWith(number)) return chapter.title;
  const rest = chapter.title.slice(number.length);
  return rest === '' || /^[\s.:)·–—-]/u.test(rest) ? rest.replace(/^[\s.:)·–—-]+/u, '') : chapter.title;
}

/** Where a day's reading went (story VT3): "Chapter 10 · La decisión", or "Chapters 5 to 9 · last read: Tom, el vendedor". */
export function dayChaptersText(from: ChapterName | null, to: ChapterName | null, last: ChapterName | null): string {
  if (!from || !to) return last ? chapterText(last) : '';
  if (from.number === to.number) return chapterText(to);
  const tail = last ? ` · last read: ${titleWithoutNumber(last) || `chapter ${last.number}`}` : '';
  return `Chapters ${from.number} to ${to.number}${tail}`;
}
