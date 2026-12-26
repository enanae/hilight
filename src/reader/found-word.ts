/**
 * Marks a word revealed from a word's page (Reader.revealWord, book-words.css) until the reader's next step in the book:
 * a press on the page, or another word revealed. A mark that faded on a timer was gone before readers found it (R21,
 * graham-8), and a message lasts until the next step (style guide 2.7).
 */
const FOUND_CLASS = 'hl-found';

export function markFoundWord(content: HTMLElement, scroller: HTMLElement, span: HTMLElement): void {
  for (const old of content.querySelectorAll(`.${FOUND_CLASS}`)) old.classList.remove(FOUND_CLASS);
  span.classList.add(FOUND_CLASS);
  const unmark = () => {
    span.classList.remove(FOUND_CLASS);
    scroller.removeEventListener('pointerdown', unmark, true);
  };
  scroller.addEventListener('pointerdown', unmark, true);
}
