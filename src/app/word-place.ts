/**
 * Where a word is in its block of text, so the same word can be found again
 * after the block's words are split anew (an analyser loaded, a word fixed):
 * the spans are replaced, but the block and its characters stay.
 */
import { firstPiece } from '../phrases/selection';
import { blockOf } from '../text/blocks';
import { blockRuns, runPlace } from '../text/block-model';

export interface WordPlace {
  block: Element;
  offset: number;
}

/** The place of a word span: its block, and how many characters of the block come before it. */
export function placeOf(span: HTMLElement): WordPlace | null {
  const node = span.firstChild;
  if (!(node instanceof Text)) return null;
  const block = blockOf(span);
  const place = runPlace(node);
  if (!place) return null;
  return { block, offset: place.run.offsets[place.index]! };
}

/** The word span at a place, by its first piece: the span whose text covers the offset; null when no word is there. */
export function spanAt(place: WordPlace): HTMLElement | null {
  if (!place.block.isConnected) return null;
  for (const run of blockRuns(place.block)) {
    for (let i = 0; i < run.nodes.length; i++) {
      const node = run.nodes[i]!;
      const start = run.offsets[i]!;
      if (place.offset >= start && place.offset < start + node.data.length) {
        const parent = node.parentElement;
        return parent?.classList.contains('hl-word') ? firstPiece(parent) : null;
      }
    }
  }
  return null;
}
