/**
 * Keeps a box from shrinking from card to card, so that the answers under it stay under the pointer (Ane's
 * press-in-place rule). Beside the list on a computer the answers follow the card; a shorter sentence on the next card
 * would otherwise lift them away from the pointer that just pressed one (R17 finding F3).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** The box keeps the tallest height a card has had when it came. */
export function useSteadyHeight(box: RefObject<HTMLElement | null>, at: number): void {
  const tallest = useRef(0);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    element.style.minHeight = '';
    tallest.current = Math.max(tallest.current, element.getBoundingClientRect().height);
    element.style.minHeight = `${tallest.current}px`;
  }, [box, at]);
}
