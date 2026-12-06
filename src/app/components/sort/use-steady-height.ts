/**
 * Keeps a box from shrinking while one sort step lasts, so that the answers under it stay under the pointer
 * (Ane's press-in-place rule). Beside the list on a computer the answers follow the card; a shorter sentence on the
 * next card would otherwise lift them away from the pointer that just pressed one (R17 finding F3).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

/** The box keeps the tallest height it has had since `step` last changed. */
export function useSteadyHeight(box: RefObject<HTMLElement | null>, step: string, at: number): void {
  const tallest = useRef({ step, height: 0 });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    if (tallest.current.step !== step) tallest.current = { step, height: 0 };
    element.style.minHeight = '';
    const height = element.getBoundingClientRect().height;
    tallest.current.height = Math.max(tallest.current.height, height);
    element.style.minHeight = `${tallest.current.height}px`;
  }, [box, step, at]);
}
