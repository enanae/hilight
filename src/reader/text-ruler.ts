/** Reads where things lie along a chapter's text, downwards or, in vertical text, leftwards (far-text.ts). */
import { scrollAxis } from './axis';

/** The screen, from the top of the text. */
export interface Screen {
  from: number;
  to: number;
  size: number;
}

/** A box read along the way its text's lines follow each other: downwards, or leftwards in vertical text. */
function readAlong(vertical: boolean) {
  return {
    start: (box: DOMRect) => (vertical ? -box.right : box.top),
    size: (box: DOMRect) => (vertical ? box.width : box.height),
  };
}

export type TextRuler = ReturnType<typeof createTextRuler>;

export function createTextRuler(content: HTMLElement, scroller: HTMLElement, vertical: boolean) {
  const along = readAlong(vertical);
  const startOf = (element: Element) => along.start(element.getBoundingClientRect());
  const sizeOf = (element: Element) => along.size(element.getBoundingClientRect());
  const top = () => startOf(content);
  /** Where the text ends, from its top. */
  const height = () => sizeOf(content);

  /** The text moved by this much along the page: the scroller follows it, so that it stays where it was on screen. */
  function scrollBy(moved: number): void {
    const axis = scrollAxis(vertical);
    axis.setOffset(scroller, axis.offset(scroller) + moved);
  }

  /** Make a change to the page, and scroll so that `anchor` stays where it was on screen. */
  function keepInPlace(anchor: Element | undefined, change: () => void): void {
    const before = anchor && startOf(anchor);
    change();
    if (!anchor || before === undefined) return;
    const moved = startOf(anchor) - before;
    if (Math.abs(moved) >= 1) scrollBy(moved);
  }

  /** The screen, from the top of the text. */
  function screen(): Screen {
    const from = startOf(scroller) - top();
    const size = sizeOf(scroller);
    return { from, to: from + size, size };
  }

  /** What the size of every paragraph depends on: the text's width, size and line spacing. */
  function shape(): string {
    const style = content.ownerDocument.defaultView?.getComputedStyle(content);
    return [vertical ? content.clientHeight : content.clientWidth, style?.fontSize, style?.lineHeight, style?.fontFamily].join('|');
  }

  return { startOf, top, height, screen, shape, keepInPlace };
}
