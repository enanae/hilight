/**
 * A long section's paragraphs off screen are left unlaid until they come near the screen (content-visibility,
 * book-words.css): opening it then lays out a screen or two, not the whole chapter. An unlaid paragraph takes a
 * guessed height; when it comes near the screen it takes its real one. Below the screen that moves nothing the
 * reader sees. Above it, the text on screen moves by the difference, unless the browser keeps it still (scroll
 * anchoring, which Safari lacks: there the page jumped under the finger, Ane on her iPhone, 6 Dec 2026).
 *
 * So nothing above the place the reader is taken to is left unlaid: the paragraphs before it are laid out before the
 * page goes there (Chrome's anchoring also let the text jump now and then). Paragraphs below are laid out as the reader comes to
 * them, and keep that height once they are passed (contain-intrinsic-block-size: auto remembers it). A fast fling or
 * the scroll bar can pass paragraphs too quickly for them to be drawn: once the scroll rests, those above the screen
 * are laid out and the page is moved back by the height they gained, in the same frame, so nothing is seen to move.
 */

/** Marks a paragraph of a long section that is always laid out (book-words.css). */
const LAID = 'data-hl-laid';

/**
 * Goes up each time paragraphs are laid out here: a measure of the section that depends on which paragraphs are laid
 * out (reader.ts measureSection) is taken again only when this or the section's height changed, not on every scrolled
 * frame (thread "Make browser scrolling always smooth", 14 Dec 2026).
 */
let laidCount = 0;

/** How many times paragraphs were laid out here so far (see laidCount). */
export function paragraphsLaid(): number {
  return laidCount;
}

function layOut(paragraph: Element): void {
  paragraph.setAttribute(LAID, '');
  laidCount++;
}

/**
 * Lay out every paragraph of content before node, and the one that holds it; with no node, every paragraph. Returns
 * whether any was not laid out before.
 */
export function layOutUpTo(content: Element, node: Node | null): boolean {
  let changed = false;
  for (const paragraph of content.querySelectorAll('p')) {
    if (node && !paragraph.contains(node) && paragraph.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING) break;
    if (paragraph.hasAttribute(LAID)) continue;
    layOut(paragraph);
    changed = true;
  }
  return changed;
}

/**
 * Safari draws a paragraph left unlaid only once it is on screen, and an iPhone scrolls ahead of the page's own code:
 * there the text came onto the screen in chunks, blank first and then drawn (Ane on her iPhone, 9 Dec 2026). So the
 * page lays the paragraphs out itself before they come near: those within this much of the screen, either way, as the
 * reader moves (layOutAhead), and the rest of the section a slice at a time once its words are marked (layOutSome).
 */
const AHEAD = '200%';

/**
 * Lay out each paragraph of content as it comes within two screens of the scroller's screen, until the returned stop
 * is called. Paragraphs above the screen are left to layOutUpTo, which keeps the text on screen where it is.
 */
export function layOutAhead(content: Element, scroller: Element, vertical: () => boolean): () => void {
  if (typeof IntersectionObserver !== 'function') return () => {};
  const observer = new IntersectionObserver(
    (entries) => {
      const screen = scroller.getBoundingClientRect();
      for (const entry of entries) {
        if (!entry.isIntersecting || before(entry.boundingClientRect, screen, vertical())) continue;
        layOut(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { root: scroller, rootMargin: AHEAD },
  );
  for (const paragraph of content.querySelectorAll(`p:not([${LAID}])`)) observer.observe(paragraph);
  return () => observer.disconnect();
}

/**
 * Lay out the next unlaid paragraphs of content, about `chars` characters of text, if they are below (or, in vertical
 * text, beyond) the scroller's screen. Returns whether there are more to lay out.
 */
export function layOutSome(content: Element, scroller: Element, vertical: boolean, chars: number): boolean {
  const unlaid = content.querySelectorAll(`p:not([${LAID}])`);
  const first = unlaid[0];
  if (!first) return false;
  // One measure for the slice: the paragraphs after the first lie further on.
  if (before(first.getBoundingClientRect(), scroller.getBoundingClientRect(), vertical)) return false;
  let taken = 0;
  for (const paragraph of unlaid) {
    if (taken >= chars) return true;
    layOut(paragraph);
    taken += paragraph.textContent?.length ?? 0;
  }
  return false;
}

/** Whether a paragraph of content is still left unlaid. */
export function hasUnlaid(content: Element): boolean {
  return content.querySelector(`p:not([${LAID}])`) !== null;
}

/** Whether box lies wholly before the screen: above it, or right of it in vertical text (whose lines run right to left). */
function before(box: DOMRectReadOnly, screen: DOMRectReadOnly, vertical: boolean): boolean {
  if (box.width + box.height === 0) return false;
  return vertical ? box.left >= screen.right : box.bottom <= screen.top;
}
