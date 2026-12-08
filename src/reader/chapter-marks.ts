/** What the reader puts into a chapter's text besides its words: the chapter start's line, and an end after each part. */
import type { Book } from '../types';
import { entriesIn, sectionParts } from './parts';
import { partEndBox } from './section-view';
import type { ChapterEnd } from './reader';

/**
 * The chapter start's line goes under the chapter's heading (round A, MA5): after the first heading when no text comes
 * before it, else above the text. Placed at once, before the place is set, as the part ends are.
 */
export function placeStartNote(content: HTMLElement, row: HTMLElement): void {
  const heading = content.querySelector('h1, h2, h3, h4, h5, h6');
  const textFirst = heading && [...content.querySelectorAll('p')].find((p) => p.textContent?.trim() && !(heading.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING));
  if (heading && !textFirst) {
    let at: Element = heading;
    while (at.parentElement && at.parentElement !== content && at.parentElement.children.length === 1) at = at.parentElement;
    at.after(row);
  } else content.before(row);
}

/**
 * An end after each part but the last, in a section that holds several (tales in one file): placed before the next
 * part's first element, at once, before the place is set, so that the text does not move under it afterwards.
 * Returns the boxes placed, for clearPartEnds. `writing`: the text's writing mode, which the boxes take.
 */
export function placePartEnds(content: HTMLElement, offer: ChapterEnd, book: Book, sectionIndex: number, writing: string | undefined): HTMLElement[] {
  const placed: HTMLElement[] = [];
  if (!offer.part) return placed;
  const parts = sectionParts(content, [], entriesIn(book.toc, sectionIndex));
  for (let i = 1; i < parts.length; i++) {
    let at = parts[i]!.start;
    if (!at) continue;
    // An anchor inside a heading or a line: the end goes before the block that holds it.
    while (at.parentElement && at.parentElement !== content && getComputedStyle(at).display.startsWith('inline')) at = at.parentElement;
    const { host, body } = partEndBox(content.ownerDocument);
    if (writing) host.dataset.writing = writing;
    at.before(host);
    placed.push(host);
    offer.part(body, { sectionIndex, part: i - 1, label: parts[i - 1]!.label });
  }
  return placed;
}

/** Take the part-end boxes out of the text, their cards first. */
export function clearPartEnds(boxes: readonly HTMLElement[], offer: ChapterEnd | null | undefined): void {
  for (const box of boxes) {
    const body = box.shadowRoot?.lastElementChild;
    if (body instanceof HTMLElement) offer?.part?.(body, null);
    box.remove();
  }
}

/**
 * The button under a chapter's text: "Go on to" the next chapter's title, or to "the next chapter" when it has none.
 * In vertical and right-to-left text an arrow points the way the book goes, to the left (story V4).
 */
export function goOnLabel(book: Book | null, next: number | null, noun: string, backward: boolean): string {
  const title = book && next !== null ? entriesIn(book.toc, next)[0]?.label : undefined;
  return `Go on to ${title ?? `the next ${noun}`}${backward ? ' ←' : ''}`;
}
