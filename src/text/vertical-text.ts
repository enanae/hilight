/**
 * Whether an element of the book is in vertical text, without making the browser work out styles.
 *
 * Next word asked the browser for the word's writing-mode at every press (getComputedStyle), which first brought the
 * styles of the chapter up to date after the classes the press had just changed. In the book the reader names the
 * writing direction on the host of the book's text (reader.ts, data-writing), so it is read there; outside the book's
 * shadow root (tests, text drawn elsewhere) the browser is asked as before.
 */
export function inVerticalText(element: Element): boolean {
  const root = element.getRootNode();
  if (typeof ShadowRoot === 'function' && root instanceof ShadowRoot && root.host instanceof HTMLElement) {
    return root.host.dataset.writing?.startsWith('vertical') ?? false;
  }
  return element.ownerDocument.defaultView?.getComputedStyle(element).writingMode?.startsWith('vertical') ?? false;
}
