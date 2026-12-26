/**
 * How far through the shown section the place is, by its text: the characters before the first word on screen, out
 * of the section's text. Rows the app draws between the text (a part's end, a chapter's end, a title page) take room
 * on screen but hold none of the book's text, and how many are drawn changes once a book's chapters are known: by the
 * scroll alone, one place read 25% on the start page and 21% once the book was open again (R23 nina-10). The scroll
 * stands in while there is no word to count from (a section being marked, a page of pictures) and at either edge.
 */

interface TextOffsets {
  total: number;
  of(span: HTMLElement): number | undefined;
}

/** The place, 0 to 1, or null where the text cannot tell it. */
export function textFractionOf(scroller: HTMLElement, offsetsOf: () => TextOffsets | null, firstWord: () => HTMLElement | null): number | null {
  // Nothing laid out (a hidden page): no word is on screen more than another.
  const box = scroller.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return null;
  const offsets = offsetsOf();
  if (!offsets || offsets.total === 0) return null;
  const first = firstWord();
  const at = first ? offsets.of(first) : undefined;
  return at === undefined ? null : Math.min(1, at / offsets.total);
}
