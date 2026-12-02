/**
 * Drop caps drawn as pictures. Many scanned books (Project Gutenberg's among
 * them) set a chapter's first letter as an ornate image with the letter as
 * its alt text: <img alt="E"> followed by "ntre la muerte". The reader then
 * sees the word "ntre", which no dictionary knows, and an example sentence
 * starts with it. Such a picture is replaced by its letter, so that the
 * word is whole again; the book's own style for its wrapper (often a float)
 * still sets it apart.
 */

/** A drop cap's alt text: one or two letters (a ligature such as "Æ", or "Ch"). */
const LETTERS = /^\p{L}{1,2}$/u;
/** The text right after it continues the word: a lowercase letter. */
const CONTINUES = /^\p{Ll}/u;

const BLOCKS = new Set(['p', 'div', 'blockquote', 'li', 'td', 'section', 'body', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

/** Replace every picture of a letter that starts a word with the letter itself. Returns how many were replaced. */
export function joinDropCaps(root: Document | Element): number {
  const doc = root instanceof Document ? root : root.ownerDocument;
  let joined = 0;
  for (const img of Array.from(root.getElementsByTagNameNS('*', 'img'))) {
    const alt = img.getAttribute('alt')?.trim() ?? '';
    if (!LETTERS.test(alt)) continue;
    const block = blockAround(img);
    if (!block || textBefore(block, img).trim() !== '' || !CONTINUES.test(textAfter(block, img))) continue;
    img.replaceWith(doc.createTextNode(alt));
    joined++;
  }
  return joined;
}

function blockAround(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) if (BLOCKS.has(p.localName.toLowerCase())) return p;
  return null;
}

/** The block's text before the element. */
function textBefore(block: Element, el: Element): string {
  const range = block.ownerDocument.createRange();
  range.setStart(block, 0);
  range.setEndBefore(el);
  return range.toString();
}

/** The first characters of the block's text after the element. */
function textAfter(block: Element, el: Element): string {
  const range = block.ownerDocument.createRange();
  range.setStartAfter(el);
  range.setEnd(block, block.childNodes.length);
  return range.toString().slice(0, 4);
}
