/**
 * The blocks that hold given words: where saved phrases are matched again when those words' dictionary forms arrive
 * (reader.ts, rechunk), instead of every block of the chapter.
 */
import { blockOf } from '../text/blocks';

/** Words past which every block is matched again anyway: looking up and ordering their blocks would cost as much. */
export const MAX_WORDS = 64;

/**
 * The blocks that hold a span of one of `words`, found by the reader's index of spans by word: those from the block
 * of `onScreen` on first, in the text's order, then those before it. Null when there are more than MAX_WORDS words.
 */
export function blocksHolding(
  words: readonly string[],
  index: ReadonlyMap<string, readonly HTMLElement[]>,
  content: Element,
  onScreen: Element | null,
): Element[] | null {
  if (words.length > MAX_WORDS) return null;
  const blocks = new Set<Element>();
  for (const word of words) for (const span of index.get(word) ?? []) if (span.isConnected) blocks.add(blockOf(span, content));
  const inOrder = [...blocks].sort(textOrder);
  const shown = onScreen ? blockOf(onScreen, content) : null;
  const first = shown ? inOrder.findIndex((block) => block === shown || textOrder(block, shown) > 0) : -1;
  return first <= 0 ? inOrder : [...inOrder.slice(first), ...inOrder.slice(0, first)];
}

function textOrder(a: Element, b: Element): number {
  if (a === b) return 0;
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}
