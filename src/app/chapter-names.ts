/**
 * How the Vocabulary tab names a place in the book (stories VT3, VT6): by its chapter's number among the story's
 * chapters and its title, "Chapter 10 · La decisión", numbered as Contents and the bottom bar number them (bookChapters).
 */
import { bookChapters, entryAtKey, unmeasured } from './book-chapters';
import type { TocItem } from '../types';

export interface ChapterName {
  /** Its number among the story's chapters (bookChapters); null while the story is not known, when only its title is said. */
  number: number | null;
  title: string;
}

/** A namer of sections (chapterNamer), with every chapter of the book in order: those sharing a file count too. */
export type ChapterNamer = ((section: number) => ChapterName | null) & { chapters: readonly ChapterName[] };

/**
 * A namer of sections: the chapter a section is in, among the book's chapters given by their keys (bookChapters, as
 * Contents and the bottom bar count them; kept with the book's reading record for a book not open). With no keys, the
 * story is not known yet: the chapters are found from the sections alone and named by their titles, with no number,
 * so that a title page never makes Capítulo I "Chapter 3". Null before the first chapter, and in a file where more than
 * one of them begins; those chapters still count among the book's chapters.
 */
export function chapterNamer(toc: readonly TocItem[], chapterKeys: readonly string[] | null): ChapterNamer {
  const keys = chapterKeys ?? (({ lengths, story }) => bookChapters(toc, lengths, story))(unmeasured(toc));
  const chapters = keys
    .map((key) => entryAtKey(toc, key))
    .filter((item): item is TocItem => item?.location != null)
    .map((item, i) => ({ number: chapterKeys ? i + 1 : null, title: item.label.trim(), section: item.location!.sectionIndex }));
  // Where several chapters begin in one file (a collection of tales in one part), a place in that file cannot be told
  // apart from the next tale's without its position there: it gets no name rather than a wrong one.
  const startsIn = new Map<number, number>();
  for (const chapter of chapters) startsIn.set(chapter.section, (startsIn.get(chapter.section) ?? 0) + 1);
  const named = chapters.map(({ number, title }) => ({ number, title }));
  const namer = (section: number): ChapterName | null => {
    if ((startsIn.get(section) ?? 0) > 1) return null;
    let found: ChapterName | null = null;
    chapters.forEach((chapter, i) => {
      if (chapter.section <= section) found = named[i]!;
    });
    return found;
  };
  return Object.assign(namer, { chapters: named });
}

/** "Chapter 10 · La decisión"; just "Chapter 10" for a chapter whose title is its number; its title alone with no number. */
export function chapterText(chapter: ChapterName): string {
  if (chapter.number === null) return chapter.title;
  const title = titleWithoutNumber(chapter);
  return title === '' ? `Chapter ${chapter.number}` : `Chapter ${chapter.number} · ${title}`;
}

/** A chapter's title without its own number in front, as many books give it ("1 El niño que vivió", "3. Le départ"). */
export function titleWithoutNumber(chapter: ChapterName): string {
  if (chapter.number === null) return chapter.title;
  const number = String(chapter.number);
  if (!chapter.title.startsWith(number)) return chapter.title;
  const rest = chapter.title.slice(number.length);
  return rest === '' || /^[\s.:)·–—-]/u.test(rest) ? rest.replace(/^[\s.:)·–—-]+/u, '') : chapter.title;
}

/** Where a day's reading went (story VT3): "Chapter 10 · La decisión", or "Chapters 5 to 9 · last read: Tom, el vendedor". */
export function dayChaptersText(from: ChapterName | null, to: ChapterName | null, last: ChapterName | null): string {
  if (!from || !to) return last ? chapterText(last) : '';
  if (from.number === to.number && from.title === to.title) return chapterText(to);
  // Before the story is known the chapters have no numbers: the one read last is named.
  if (from.number === null || to.number === null) return chapterText(last ?? to);
  const tail = last ? ` · last read: ${titleWithoutNumber(last) || `chapter ${last.number}`}` : '';
  return `Chapters ${from.number} to ${to.number}${tail}`;
}
