/**
 * Where a book's story ends (story RK3): before the back matter that follows it, such as Project Gutenberg's licence,
 * a publisher's credits or "Sobre este libro". How far the reader is counts the story only, and the book's end comes
 * after its last chapter; the back matter stays in the book and can be read. An afterword or a reader's questions are
 * not found as back matter: they count as the story unless the reader moves the end ("This book, as HiLight read it").
 */
import type { Book } from '../types';
import { textOffsetOf } from './text-place';

/** A place in a book: a section, the characters of its text before the place, and that as a share of its text (0..1). */
export interface StoryPlace {
  sectionIndex: number;
  textOffset: number;
  share: number;
}

/** Project Gutenberg's licence at the end of a book. */
const GUTENBERG_END = '#pg-footer, .pg-boilerplate';

/** The headings of back matter, in the languages HiLight reads. */
const BACK_TITLES =
  /^(sobre este (libro|livro)|about (this|the) (book|text)|credits?|créditos|crédits|crediti|colophon|colofón|impressum|licen[cs][ea]|licencia|lizenz|licenza|licença|à propos de ce livre|über dieses buch|informazioni su questo libro|over dit boek|om (denne|den här) (boka|boken|bog|bogen)|om boka|o tej książce|tietoa kirjasta|この本について|关于本书|關於本書|이 책에 대하여|이 책에 대해)/iu;

/** What a licence, a credit or a source says. */
const BACK_MARKS = /creative\s?commons|\bcc[ -]by\b|licen[cs][ea]|lizenz|licenza|licença|copyright|©|\bisbn\b|project gutenberg|https?:\/\/\S+/giu;
/** Marks a section has at least, and at least per thousand characters, to be back matter without a heading saying so. */
const MIN_MARKS = 3;
const MARKS_PER_THOUSAND = 1;

/** Sections at the end of a book looked at, at most: back matter is a few pages. */
const MAX_BACK_SECTIONS = 6;

/**
 * Where the story ends: the start of the back matter after it, or null when the book has none (the story runs to the
 * end of the file). The end is a place in the text, so that a licence in the same file as the last chapter is left out.
 */
export async function findStoryEnd(book: Pick<Book, 'sectionCount' | 'section'>): Promise<StoryPlace | null> {
  const copy = document.implementation.createHTMLDocument('').createElement('div');
  let end: StoryPlace | null = null;
  const lowest = Math.max(0, book.sectionCount - MAX_BACK_SECTIONS);
  for (let sectionIndex = book.sectionCount - 1; sectionIndex >= lowest; sectionIndex--) {
    copy.innerHTML = (await book.section(sectionIndex).catch(() => null))?.html ?? '';
    const total = copy.textContent?.length ?? 0;
    if (total === 0 || !/\p{L}/u.test(copy.textContent ?? '')) continue;
    const licence = copy.querySelector(GUTENBERG_END);
    if (licence) {
      const textOffset = textOffsetOf(copy, licence);
      // Only the licence in this file: the story ends where it starts, unless nothing comes before it.
      if (/\p{L}/u.test((copy.textContent ?? '').slice(0, textOffset))) return { sectionIndex, textOffset, share: textOffset / total };
      end = { sectionIndex, textOffset: 0, share: 0 };
      continue;
    }
    if (!isBackMatter(copy)) return end;
    end = { sectionIndex, textOffset: 0, share: 0 };
  }
  // Every section looked at is back matter: too much to be the end of a book, so it is the book.
  return lowest === 0 ? null : end;
}

/** A section of back matter: under a heading that says so, or full of licences, credits and addresses. */
export function isBackMatter(root: Element): boolean {
  const heading = root.querySelector('h1, h2, h3, h4, title')?.textContent?.replace(/\s+/gu, ' ').trim() ?? '';
  if (BACK_TITLES.test(heading)) return true;
  const text = root.textContent ?? '';
  const marks = text.match(BACK_MARKS)?.length ?? 0;
  return marks >= MIN_MARKS && (marks * 1000) / Math.max(1, text.length) >= MARKS_PER_THOUSAND;
}
