/**
 * Keeps a box from shrinking from card to card, so that the answers under it stay under the pointer (Ane's
 * press-in-place rule). Beside the list on a computer the answers follow the card; a shorter sentence on the next card
 * would otherwise lift them away from the pointer that just pressed one (R17 finding F3).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * The box keeps the tallest height a card has had when it came. A card that grows for its definition is not measured
 * again: it never gets lower than it was, and the next card does not keep the added height. In whole pixels: the sheet
 * stands on the foot of the screen, and at a part of a pixel a hairline showed across its paper.
 */
export function useSteadyHeight(box: RefObject<HTMLElement | null>, at: number): void {
  const tallest = useRef(0);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    element.style.minHeight = '';
    tallest.current = Math.max(tallest.current, Math.ceil(element.getBoundingClientRect().height));
    element.style.minHeight = `${tallest.current}px`;
  }, [box, at]);
}
