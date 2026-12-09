/**
 * The place a reader comes back to (motion round 3 done wide, 9 Dec 2026: the ribbon bookmark, first for 19 of 66
 * readers ranking from pictures and last for none; the dim bar beside the line it replaces was hard to notice):
 * reopening a book, or going back to a kept place, shows that place at once, and a short ribbon, like the silk one sewn
 * into a hardback, is drawn out of the margin under the start of its line over --dur-notice. It then lies still, so a
 * reader who looks up late, reads slowly or sees poorly still finds it, and it goes once the reader scrolls on. It
 * hangs from the side the line starts on: the left, the right in right-to-left text, and above the column (lying
 * along its left side, under the line) in vertical text.
 */
import { textPointAt } from './text-place';

const MARK_CLASS = 'hl-place-mark';
/** How far the ribbon hangs out into the margin, how far it reaches under the line, and how thick it is, in px. */
const HANG_PX = 14;
const UNDER_PX = 28;
const THICK_PX = 6;
/** What a reader does to scroll on: once one of these is followed by a scroll, the bar goes. */
const READER_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Show the ribbon under the line at `textOffset` of `content`, in `scroller`; any ribbon shown before goes. */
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
    const box = ribbonBox(line, block.getBoundingClientRect(), style?.writingMode?.startsWith('vertical') === true, style?.direction === 'rtl');
    Object.assign(bar.style, { left: `${box.left - origin.left}px`, top: `${box.top - origin.top}px`, width: `${box.width}px`, height: `${box.height}px`, transformOrigin: box.from });
  };
  place();
  // Drawn out of the margin, as a ribbon is pulled across the page (book-words.css, .hl-place-mark > span).
  bar.classList.add('hl-place-ribbon-in');
  // The book settles after its place is shown (its fonts arrive and rewrap the lines, the chapter's rows take their
  // room above the text): each change of the text's size puts the bar beside its line again.
  const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null;
  resized?.observe(content);
  goesWhenTheReaderScrolls(mark, scroller, () => resized?.disconnect());
}

/** Take the ribbon away, if one is shown. */
export function clearPlaceMark(content: HTMLElement): void {
  content.querySelector(`:scope > .${MARK_CLASS}`)?.remove();
}

/**
 * The ribbon's box on screen: just under `line`, from HANG_PX out in the margin beyond the start edge of its `block` to
 * UNDER_PX into the line; `from` is the side it is drawn out from (its transform origin).
 */
export function ribbonBox(line: { left: number; right: number; top: number; bottom: number }, block: { left: number; right: number; top: number }, vertical: boolean, rtl: boolean) {
  const reach = HANG_PX + UNDER_PX;
  if (vertical) return { left: line.left - THICK_PX, top: block.top - HANG_PX, width: THICK_PX, height: reach, from: 'top' };
  const left = rtl ? block.right - UNDER_PX : block.left - HANG_PX;
  return { left, top: line.bottom - 1, width: reach, height: THICK_PX, from: rtl ? 'right' : 'left' };
}

/** The ribbon goes at the first scroll that follows something the reader did, not at the scrolls that settle the place. */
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
