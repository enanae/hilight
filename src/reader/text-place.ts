/**
 * A place in a section's text, as the number of characters of text before
 * it. Unlike a scroll position it does not change when the text is laid out
 * again (another text size, line spacing or width, another browser, a font
 * that arrives late), and unlike a word's index it does not depend on how far
 * the words have been marked: marking wraps the text in spans but leaves the
 * characters as they are.
 */

/** How many characters of text under root come before node (a word span, say). */
export function textOffsetOf(root: Node, node: Node): number {
  const range = root.ownerDocument!.createRange();
  range.setStart(root, 0);
  range.setEnd(node, 0);
  return range.toString().length;
}

/** The text node and the index in it of the character at offset, or null when the text under root is shorter. */
export function textPointAt(root: Node, offset: number): { node: Text; index: number } | null {
  if (!Number.isInteger(offset) || offset < 0) return null;
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let before = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    // A place at the end of a node is the start of the next one with text.
    if (offset < before + node.data.length) return { node, index: offset - before };
    before += node.data.length;
  }
  return null;
}

/** The box of the character at offset in the text under root, or null when there is none or it is not laid out. */
export function textBoxAt(root: Node, offset: number): DOMRect | null {
  const point = textPointAt(root, offset);
  if (!point) return null;
  const range = root.ownerDocument!.createRange();
  range.setStart(point.node, point.index);
  range.setEnd(point.node, point.index + 1);
  const box = range.getBoundingClientRect?.();
  return box && (box.width > 0 || box.height > 0) ? box : null;
}

/** Where each word of a section starts in its text, worked out in one pass: see textOffsets. */
export interface TextOffsets {
  /** The characters of text under the root. */
  total: number;
  /** How many characters of text come before the span; undefined for a span that is not one of the indexed. */
  of(span: Node): number | undefined;
}

/**
 * The text offset of every one of `spans` (in reading order, all under root) and the text's length, in one walk of
 * the text. textOffsetOf for one span reads all the text before it: asked at every scroll frame for the first and
 * last word on screen of a long chapter, that was several milliseconds a frame on a phone (thread "Find why dragging
 * feels laggy", 8 Dec 2026).
 */
export function textOffsets(root: Node, spans: readonly Node[]): TextOffsets {
  const offsets = new Map<Node, number>();
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let before = 0;
  let next = 0;
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    // A span that starts before this text, or holds it, starts at the characters counted so far.
    while (next < spans.length && spans[next]!.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) offsets.set(spans[next++]!, before);
    before += node.data.length;
  }
  while (next < spans.length) offsets.set(spans[next++]!, before);
  return { total: before, of: (span) => offsets.get(span) };
}
