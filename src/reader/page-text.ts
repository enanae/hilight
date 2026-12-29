import { blockOf, NOT_TEXT } from '../text/blocks';

/**
 * The text of the page from a word on, at most `max` characters: what the reader sees, so without the reading aids over
 * Japanese words, with a space between paragraphs. It ends with the section, and reads no further than it needs to.
 */
export function pageTextFrom(first: HTMLElement, max: number): string {
  const section = first.closest('.book-content') ?? blockOf(first);
  const walker = first.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  walker.currentNode = first;
  let text = '';
  let block: Element | null = null;
  for (let node = walker.nextNode(); node && text.length < max; node = walker.nextNode()) {
    const parent = node.parentElement!;
    if (parent.closest(NOT_TEXT)) continue;
    const own = blockOf(parent, section);
    if (block !== null && own !== block) text += ' ';
    block = own;
    text = (text + (node as Text).data).replace(/\s+/g, ' ');
  }
  return text.trim().slice(0, max);
}
