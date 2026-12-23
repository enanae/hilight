/**
 * Waiting, the one rule (motion round 8, style guide 2.13): a wait is not shown for its first WAIT_SHOWN_MS, so an answer
 * that comes sooner flashes nothing; a wait that was shown ends with what it was for fading in, in its place, so the
 * reader sees it end. The CSS side is --wait-shown, .hl-ph-line, .hl-wait-words and .hl-arrived (definition-popup.css).
 */
import { useRef } from 'preact/hooks';

/** How long a wait goes unshown: --wait-shown in theme-tokens.css. */
export const WAIT_SHOWN_MS = 400;

/**
 * Whether what `waiting` was for has just arrived after a wait the reader saw: true from the draw where `waiting` turns
 * false, if it had been true for WAIT_SHOWN_MS or more, until the next wait begins. Put `.hl-arrived` on the element
 * that takes the wait's place when it is true. `now` is for the tests.
 */
export function useArrivesAfterWait(waiting: boolean, now: () => number = () => performance.now()): boolean {
  const since = useRef<number | null>(null);
  const arrived = useRef(false);
  if (waiting) {
    if (since.current === null) since.current = now();
    arrived.current = false;
  } else if (since.current !== null) {
    arrived.current = now() - since.current >= WAIT_SHOWN_MS;
    since.current = null;
  }
  return arrived.current;
}
