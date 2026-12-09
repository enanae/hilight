import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/** The class that opens a panel that comes in by a CSS transition (style.css, vocab-panel.css, panel-frame.css). */
const OPEN = 'open';

/**
 * A panel that comes in by a CSS transition (Contents, Vocabulary) is first drawn already open, when its code arrives
 * on its first opening (lazy.tsx). A new element has no closed place for the transition to start from, so it would
 * be there at once, and on a laptop the book would slide aside behind it. Given one, it comes in as it does every
 * later time (motion.css 1). Call it before the hooks that move focus into the panel: focus waits for it to be open.
 */
export function useComesInFirstTime(open: boolean, panel: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (open && panel.current) comeInFromClosed(panel.current);
  }, []);
}

/** Put `panel` where it lies closed, at once, and let it come in from there. */
export function comeInFromClosed(panel: HTMLElement): void {
  panel.classList.remove(OPEN);
  panel.style.transition = 'none';
  // Worked out closed, with nothing moving, before it opens again: the change the transition moves through.
  void getComputedStyle(panel).transform;
  panel.style.removeProperty('transition');
  panel.classList.add(OPEN);
}
