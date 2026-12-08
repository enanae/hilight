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
 * Lay out every paragraph of content before node, and the one that holds it; with no node, every paragraph. Returns
 * whether any was not laid out before.
 */
export function layOutUpTo(content: Element, node: Node | null): boolean {
  let changed = false;
  for (const paragraph of content.querySelectorAll('p')) {
    if (node && !paragraph.contains(node) && paragraph.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING) break;
    if (paragraph.hasAttribute(LAID)) continue;
    paragraph.setAttribute(LAID, '');
    changed = true;
  }
  return changed;
}
