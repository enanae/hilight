/**
 * The place a reader comes back to (motion round 3, study 2C, 9 Dec 2026): reopening a book, or going back to a kept
 * place, shows that place at once, with a short bar in the margin beside its line. The bar stays still, so a reader
 * who looks up late, reads slowly or sees poorly still finds it, and it goes once the reader scrolls on. It sits at
 * the start of the line: on the left, on the right in right-to-left text, and above the column in vertical text.
 */
import { textPointAt } from './text-place';

const MARK_CLASS = 'hl-place-mark';
/** How far from the text the bar stands, in px, and how thick it is. */
const GAP_PX = 8;
const THICK_PX = 3;
/** What a reader does to scroll on: once one of these is followed by a scroll, the bar goes. */
const READER_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Show the bar beside the line at `textOffset` of `content`, in `scroller`; any bar shown before goes. */
export function markPlace(content: HTMLElement, scroller: HTMLElement, textOffset: number): void {
  clearPlaceMark(content);
  const point = textPointAt(content, textOffset);
  const block = point?.node.parentElement?.closest<HTMLElement>('p, li, blockquote, h1, h2, h3, h4, h5, h6, div');
  if (!point || !block) return;
  const doc = content.ownerDocument;
  const mark = doc.createElement('div');
  mark.className = MARK_CLASS;
  mark.setAttribute('aria-hidden', 'true');
  const bar = doc.createElement('span');
  mark.append(bar);
  content.append(mark);
  const range = doc.createRange();
  const place = () => {
    if (!mark.isConnected || !point.node.isConnected) return;
    range.setStart(point.node, point.index);
    range.setEnd(point.node, Math.min(point.node.length, point.index + 1));
    const line = range.getBoundingClientRect();
    if (line.width + line.height === 0) return;
    const origin = mark.getBoundingClientRect();
    const style = doc.defaultView?.getComputedStyle(block);
    const box = barBox(line, block.getBoundingClientRect(), style?.writingMode?.startsWith('vertical') === true, style?.direction === 'rtl');
    Object.assign(bar.style, { left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  };
  place();
  // The book settles after its place is shown (its fonts arrive and rewrap the lines, the chapter's rows take their
  // room above the text): each change of the text's size puts the bar beside its line again.
  const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
  resized?.observe(content);
  goesWhenTheReaderScrolls(mark, scroller, () => resized?.disconnect());
}

/** Take the bar away, if one is shown. */
export function clearPlaceMark(content: HTMLElement): void {
  content.querySelector(`:scope > .${MARK_CLASS}`)?.remove();
}

/** The bar's box on screen: beside `line`, just outside the start edge of its `block`. */
export function barBox(line: { left: number; right: number; top: number; bottom: number }, block: { left: number; right: number; top: number }, vertical: boolean, rtl: boolean) {
  if (vertical) return { left: line.left, top: block.top - GAP_PX - THICK_PX, width: line.right - line.left, height: THICK_PX };
  const left = rtl ? block.right + GAP_PX : block.left - GAP_PX - THICK_PX;
  return { left, top: line.top, width: THICK_PX, height: line.bottom - line.top };
}

/** The bar goes at the first scroll that follows something the reader did, not at the scrolls that settle the place. */
function goesWhenTheReaderScrolls(mark: HTMLElement, scroller: HTMLElement, gone: () => void): void {
  let moved = false;
  const onMove = () => {
    moved = true;
  };
  const onScroll = () => {
    if (!moved) return;
    mark.remove();
    gone();
    for (const type of READER_MOVES) scroller.removeEventListener(type, onMove);
    scroller.removeEventListener('scroll', onScroll);
  };
  for (const type of READER_MOVES) scroller.addEventListener(type, onMove, { passive: true });
  scroller.addEventListener('scroll', onScroll, { passive: true });
}
