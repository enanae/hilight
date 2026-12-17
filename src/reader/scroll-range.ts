/**
 * Keep the book's scroll inside the text when the page grows shorter (thread "Fix the chapter end in short chapters",
 * 11 Dec 2026). Chrome and Firefox pull a scroller back when what it holds shrinks below where it was scrolled to;
 * Safari on the iPhone does not: after the opened chapter end was taken away (a "Hide" button, removed 17 Dec), the book
 * stayed scrolled past its own end, and the screen showed a blank or half-empty page (iPhone simulator, Safari 26).
 * So whenever the book's page changes size, a scroll past the end is brought back to the end, as other browsers do.
 */
import { scrollAxis } from './axis';

export function keepScrollInRange(scroller: HTMLElement, page: HTMLElement, vertical: () => boolean): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {};
  const observer = new ResizeObserver(() => {
    pullBackInside(scroller, vertical());
    // Safari on the iPhone scrolls in another process, which can hand its old place back a moment later: once more
    // after the next frame.
    requestAnimationFrame(() => pullBackInside(scroller, vertical()));
  });
  observer.observe(page);
  return () => observer.disconnect();
}

/** Bring a scroll past the end of the scroller back to its end. */
export function pullBackInside(scroller: HTMLElement, vertical: boolean): void {
  const axis = scrollAxis(vertical);
  const range = axis.range(scroller);
  if (axis.offset(scroller) > range) axis.setOffset(scroller, range);
}
