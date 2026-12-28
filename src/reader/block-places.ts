/**
 * Where each paragraph of a chapter lies along the page, measured once with the whole chapter laid out and kept true
 * after a change, for leaving the far ones out of the layout (far-text.ts).
 */
import { leafBlocks } from './held-back';
import type { TextRuler } from './text-ruler';

export interface Measured {
  blocks: Element[];
  /** Where each block starts along the page, from the top of the text, then where the text ends. */
  starts: number[];
  indexOf: Map<Element, number>;
  /** Whether each block is left out. */
  out: boolean[];
  spaces: HTMLElement[];
  height: number;
  /** What the size of every block depends on: the text's width, size and line spacing when it was measured. */
  shape: string;
  /** The heights of the blocks left out were worked out from a change of the text's width, not measured (reshape). */
  estimated?: boolean;
}

/** The chapter's paragraphs and where each lies, with the whole chapter laid out; null when it has none. */
export function measure(content: HTMLElement, ruler: TextRuler): Measured | null {
  // Only blocks in the text's flow: one placed on its own (position: absolute or fixed) lies where it is put,
  // not after the block before it, and would size the empty block before it wrongly.
  const view = content.ownerDocument.defaultView;
  const blocks = leafBlocks(content).filter((block) => {
    const style = view?.getComputedStyle(block);
    return !style || (style.display !== 'none' && style.position !== 'absolute' && style.position !== 'fixed');
  });
  if (blocks.length === 0) return null;
  const from = ruler.top();
  const starts = blocks.map((block) => ruler.startOf(block) - from);
  starts.push(ruler.height());
  return { blocks, starts, indexOf: new Map(blocks.map((block, i) => [block, i])), out: blocks.map(() => false), spaces: [], height: ruler.height(), shape: ruler.shape() };
}

/** The block of content that holds node, as an index, or -1. */
export function blockAt(m: Measured, content: HTMLElement, node: Node | null): number {
  for (let at: Node | null = node; at && at !== content; at = at.parentNode) {
    const index = m.indexOf.get(at as Element);
    if (index !== undefined) return index;
  }
  return -1;
}

/** The first block that node holds or that comes after it, as an index; the number of blocks when none does. */
export function firstBlockFrom(m: Measured, node: Node): number {
  let low = 0;
  let high = m.blocks.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (node.compareDocumentPosition(m.blocks[middle]!) & Node.DOCUMENT_POSITION_FOLLOWING) high = middle;
    else low = middle + 1;
  }
  return low;
}

/**
 * What changed since the text was measured: nothing; 'blocks', when a block laid out changed size (the chapter's end
 * drawn below the text, a picture that came, a block put in by the app), which moves the blocks after it and changes
 * none left out; 'shape', when the text's width, size or line spacing did, which changes every block's height alike;
 * or 'gone', when a block was taken away.
 */
export function whatChanged(m: Measured, ruler: TextRuler): 'blocks' | 'shape' | 'gone' | null {
  if (m.blocks.some((block) => !block.isConnected)) return 'gone';
  if (ruler.shape() !== m.shape) return 'shape';
  return Math.abs(ruler.height() - m.height) >= 1 ? 'blocks' : null;
}

/**
 * After a block laid out changed size: each block laid out is where it now is, and each one left out moved with the
 * block laid out before it. Only read: the empty blocks already keep what follows them where it now is.
 */
export function measureAgain(m: Measured, ruler: TextRuler): void {
  const from = ruler.top();
  let shift = 0;
  m.blocks.forEach((block, i) => {
    if (m.out[i]) {
      m.starts[i]! += shift;
      return;
    }
    const start = ruler.startOf(block) - from;
    shift = start - m.starts[i]!;
    m.starts[i] = start;
  });
  m.height = ruler.height();
  m.starts[m.blocks.length] = m.height;
}

/**
 * After the text's width, size or line spacing changed: each block laid out is measured where it now is, and each one
 * left out is taken to have grown or shrunk as the blocks laid out did together, so that the far paragraphs stay left
 * out. Bringing them all back laid out the whole chapter twice, at once and again to measure it: opening Vocabulary
 * beside a 14,506-word Finnish chapter took 0.38 s longer at phone speed (23 Dec 2026), and a press of Larger text in a
 * 30,000-word one 4.8 s (24 Dec 2026). The text on screen stays where it is.
 */
export function reshape(m: Measured, ruler: TextRuler, spaceOf: (block: Element) => Element | undefined): void {
  const from = ruler.top();
  const { blocks, out } = m;
  const tops = blocks.map((block, i) => (out[i] ? 0 : ruler.startOf(block) - from));
  /** Where a block laid out now ends: where the next block, or the empty block standing for it, starts. */
  const endOf = (i: number) => {
    const next = i + 1 < blocks.length ? (out[i + 1] ? spaceOf(blocks[i + 1]!) : blocks[i + 1]) : undefined;
    return next ? ruler.startOf(next) - from : ruler.height();
  };
  const heights = blocks.map((_, i) => m.starts[i + 1]! - m.starts[i]!);
  let before = 0;
  let after = 0;
  blocks.forEach((_, i) => {
    if (out[i]) return;
    before += heights[i]!;
    heights[i] = endOf(i) - tops[i]!;
    after += heights[i]!;
  });
  const ratio = before > 0 ? after / before : 1;
  const fromScreen = ruler.screen().from;
  const anchor = blocks.find((_, i) => !out[i] && tops[i]! + heights[i]! > fromScreen);
  const starts = [out[0] ? m.starts[0]! : tops[0]!];
  blocks.forEach((_, i) => starts.push(starts[i]! + (out[i] ? heights[i]! * ratio : heights[i]!)));
  m.starts = starts;
  m.height = starts[blocks.length]!;
  m.shape = ruler.shape();
  m.estimated = true;
  ruler.keepInPlace(anchor, () => {
    for (const space of m.spaces) {
      const first = m.indexOf.get(space.nextElementSibling!)!;
      let last = first;
      while (last + 1 < blocks.length && out[last + 1]) last++;
      space.style.blockSize = `${starts[last + 1]! - starts[first]!}px`;
    }
  });
}
