/**
 * The direction the reader scrolls in. Text set in horizontal lines scrolls
 * down; text set top to bottom (vertical-rl) scrolls to the left, and its
 * scrollLeft runs from 0 at the right edge to negative values.
 */

/** The scroll properties the axis reads and writes. */
type Scrollable = Pick<
  HTMLElement,
  'scrollTop' | 'scrollLeft' | 'scrollHeight' | 'scrollWidth' | 'clientHeight' | 'clientWidth' | 'scrollBy'
>;

export interface ScrollAxis {
  /** How far the scroller is from the start of the text, in px (0 or more). */
  offset(el: Scrollable): number;
  setOffset(el: Scrollable, px: number): void;
  /** The largest offset. */
  range(el: Scrollable): number;
  /** The scroller's size along the axis: one screen. */
  screen(el: Scrollable): number;
  /** Scroll by px towards the end of the text (negative: towards the start). */
  scrollBy(el: Scrollable, px: number, behavior?: ScrollBehavior): void;
}

const downwards: ScrollAxis = {
  offset: (el) => el.scrollTop,
  setOffset: (el, px) => (el.scrollTop = px),
  range: (el) => Math.max(0, el.scrollHeight - el.clientHeight),
  screen: (el) => el.clientHeight,
  scrollBy: (el, px, behavior) => el.scrollBy({ top: px, behavior }),
};

const leftwards: ScrollAxis = {
  offset: (el) => Math.max(0, -el.scrollLeft),
  setOffset: (el, px) => (el.scrollLeft = -px),
  range: (el) => Math.max(0, el.scrollWidth - el.clientWidth),
  screen: (el) => el.clientWidth,
  scrollBy: (el, px, behavior) => el.scrollBy({ left: -px, behavior }),
};

/** 'smooth', or 'auto' (a jump) when the reader's system asks for reduced motion. */
export function smoothScroll(): ScrollBehavior {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

export function scrollAxis(vertical: boolean): ScrollAxis {
  return vertical ? leftwards : downwards;
}

/**
 * Where a box sits in reading order: `line` grows from one line to the next
 * (downwards, or leftwards from column to column in vertical text), `along`
 * grows along a line.
 */
export function linePosition(rect: DOMRect, vertical: boolean): { line: number; along: number } {
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  return vertical ? { line: -x, along: y } : { line: y, along: x };
}

/** The line of the edge a page's text starts at, as linePosition counts lines: its top, or its right side in vertical text. */
export function startLine(screen: DOMRect, vertical: boolean): number {
  return vertical ? -screen.right : screen.top;
}

/** The screen edge whose tap pages forward: the side the text moves towards. */
export function forwardEdge(rtl: boolean, vertical: boolean): 'left' | 'right' {
  return rtl || vertical ? 'left' : 'right';
}

/**
 * A wheel rolled up or down over a part of the page that scrolls that way itself and has room to (the end of a
 * vertical book, which scrolls inside its strip): the roll is that part's, not the book's.
 */
export function wheelScrollsInside(event: WheelEvent, scroller: HTMLElement): boolean {
  if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return false;
  for (const target of event.composedPath()) {
    if (target === scroller) return false;
    if (!(target instanceof HTMLElement) || !/auto|scroll/.test(getComputedStyle(target).overflowY)) continue;
    const room = event.deltaY > 0 ? target.scrollHeight - target.clientHeight - target.scrollTop : target.scrollTop;
    if (room > 1) return true;
  }
  return false;
}
