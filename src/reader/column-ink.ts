/**
 * Where the text of a vertical page is drawn: the runs of ink that its columns are found from (vertical-pages.ts).
 *
 * It is read again at each page turn, as the text may have changed since. Reading a whole chapter of 60,000 characters
 * took 0.6 s at each turn on a slow phone (24 Dec 2026), so a paragraph away from the screen that is as large as when it
 * was last read, in text of the same size, keeps what was read then. Those near the screen are always read again.
 */
import { scrollAxis } from './axis';
import { FAR, SPACE } from './far-text';
import { holdsBlocks } from './held-back';

/** A run of ink across the page, in px from the text's start (its right edge in vertical text): `from` < `to`. */
export interface Ink {
  from: number;
  to: number;
}

/** The coloured cards after the text: what the reader is offered at the end of a chapter, and of the book. */
const END_CARD = '.hl-end-open, .hl-book-end-area';
/**
 * Elements measured as one piece of ink, beside the text: pictures, buttons, the cards after the text, whose colour
 * reaches further than their words, and an empty block that stands for text left out of the layout, which counts as many
 * pages as that text fills.
 */
const SOLID = `img, svg, video, canvas, button, hr, ${END_CARD}, [${SPACE}]`;

/** Paragraphs within this many screens of the screen are always read again. */
const NEAR_SCREENS = 1;

/** A paragraph's ink as last read, in px from its own right edge, and what it depends on: its size and the text's. */
interface Kept {
  shape: string;
  ink: Ink[];
}

export interface InkReader {
  /** The runs of ink of the text in `root`, in px from the text's start, as the scroller shows it now. */
  inkOf(root: ParentNode): Ink[];
}

export function createInkReader(scroller: HTMLElement): InkReader {
  const kept = new WeakMap<Element, Kept>();

  function inkOf(root: ParentNode): Ink[] {
    const screen = scroller.getBoundingClientRect();
    const offset = scrollAxis(true).offset(scroller);
    const reach = NEAR_SCREENS * screen.width;
    const blocks = blocksOf(root);
    const text = textSize(blocks);
    return blocks.flatMap((block) => {
      if (block.hasAttribute(FAR)) return [];
      const box = block.getBoundingClientRect();
      const near = box.right >= screen.left - reach && box.left <= screen.right + reach;
      const shape = `${box.width.toFixed(1)} ${box.height.toFixed(1)} ${text}`;
      let read = near ? undefined : kept.get(block);
      if (read?.shape !== shape) kept.set(block, (read = { shape, ink: inkIn(block, box.right) }));
      const start = screen.right - box.right + offset;
      return read.ink.map(({ from, to }) => ({ from: start + from, to: start + to }));
    });
  }

  function textSize(blocks: readonly Element[]): string {
    const style = blocks[0] && scroller.ownerDocument.defaultView?.getComputedStyle(blocks[0]);
    return style ? `${style.fontSize} ${style.lineHeight} ${style.fontFamily}` : '';
  }

  return { inkOf };
}

/** The blocks of text in `root`, each to be read as a whole: a wrapper of blocks that has text of its own is one. */
function blocksOf(root: ParentNode): Element[] {
  return [...root.children].flatMap((child) => (holdsBlocks(child) && !hasOwnText(child) && !child.matches(END_CARD) ? blocksOf(child) : [child]));
}

function hasOwnText(element: Element): boolean {
  return [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
}

/** The runs of ink in `block`, in px from `right`. */
function inkIn(block: Element, right: number): Ink[] {
  const ink: Ink[] = [];
  const add = (rect: DOMRect) => {
    if (rect.width <= 0 || rect.height <= 0) return;
    ink.push({ from: right - rect.right, to: right - rect.left });
  };
  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) add(rect);
  }
  if (block.matches(SOLID)) add(block.getBoundingClientRect());
  block.querySelectorAll(SOLID).forEach((element) => add(element.getBoundingClientRect()));
  return ink;
}
