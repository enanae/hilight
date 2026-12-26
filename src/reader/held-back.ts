/**
 * A long section opened at its top shows its first screens before the browser lays out the rest:
 * the blocks after them are left out of the layout, then put back a slice at a time.
 */

const LATER = 'data-hl-later';
/** Appended to a selector: the elements outside every held block. */
export const NOT_HELD = `:not([${LATER}], [${LATER}] *)`;
const WRAPPERS = new Set(['DIV', 'SECTION', 'ARTICLE', 'MAIN', 'BODY']);
const BLOCKS = ':scope > :is(p, div, section, article, h1, h2, h3, h4, h5, h6, blockquote, ul, ol, table, figure, pre, hr)';

/** A wrapper of the book's blocks (a chapter's div), which is held back block by block rather than whole. */
export function holdsBlocks(element: Element): boolean {
  return WRAPPERS.has(element.tagName.toUpperCase()) && element.querySelector(BLOCKS) !== null;
}

/** Leave the blocks after the first shownChars characters of text out of the layout; returns them in order. */
export function holdBack(content: Element, shownChars: number): Element[] {
  const held: Element[] = [];
  let seen = 0;
  const walk = (parent: Element) => {
    for (const child of parent.children) {
      if (seen >= shownChars) {
        held.push(child);
        continue;
      }
      const length = child.textContent?.length ?? 0;
      if (seen + length > shownChars && holdsBlocks(child)) walk(child);
      else seen += length;
    }
  };
  walk(content);
  for (const element of held) element.setAttribute(LATER, '');
  return held;
}

/** The blocks of content in order: its children, and those of each wrapper of blocks (holdsBlocks) in place of it. */
export function leafBlocks(content: Element): Element[] {
  const blocks: Element[] = [];
  const walk = (parent: Element) => {
    for (const child of parent.children) {
      if (holdsBlocks(child)) walk(child);
      else blocks.push(child);
    }
  };
  walk(content);
  return blocks;
}

/** Whether the node is inside a block still left out. */
export function isHeld(node: Node | undefined): boolean {
  return node?.parentElement?.closest(`[${LATER}]`) != null;
}

/** Put back the held blocks from index from, about chars characters of text; returns the index to go on from. */
export function putBack(held: Element[], from: number, chars: number): number {
  let given = 0;
  let at = from;
  while (at < held.length && given < chars) {
    const element = held[at++]!;
    element.removeAttribute(LATER);
    given += element.textContent?.length ?? 0;
  }
  return at;
}
