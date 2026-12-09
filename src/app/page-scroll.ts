/**
 * The page itself never scrolls: #app holds the screen, and what scrolls is inside it. iOS scrolls the page anyway
 * to bring a focused field above the keyboard, and once the keyboard has gone it can leave the page scrolled, the
 * book's name under the status bar (seen 4 Dec, 51 px). When the visible area is the whole window again, the page
 * goes back to its top.
 */
export function startPageScrollReset(view: VisualViewport | null = typeof window === 'undefined' ? null : window.visualViewport): () => void {
  if (!view) return () => {};
  const reset = () => {
    const keyboardUp = view.height < window.innerHeight - 1 || isTextField(document.activeElement);
    if (!keyboardUp && (window.scrollY !== 0 || window.scrollX !== 0)) window.scrollTo(0, 0);
  };
  view.addEventListener('resize', reset);
  window.addEventListener('focusout', reset);
  return () => {
    view.removeEventListener('resize', reset);
    window.removeEventListener('focusout', reset);
  };
}

/** A field the reader types in: a key pressed there is typing, not a move in the book. */
export function isTextField(element: EventTarget | null): boolean {
  return element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'range'].includes(element.type)) || (element instanceof HTMLElement && element.isContentEditable);
}
