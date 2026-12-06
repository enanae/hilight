/**
 * The list's bars fold away while the reader scrolls down through it, and come back with any scroll up (story VT17):
 * on a phone held upright the top folds to one short bar and the bottom to the level row alone. Only the reader's own
 * scrolling folds them: the list scrolled for them (to the word looked at last) leaves the bars as they are.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

/** How far down the list must be before the bars fold, and how far a scroll must go to count, in pixels. */
const FOLD_BELOW_PX = 48;
const STEP_PX = 6;
/** How long after a touch or the wheel a scroll counts as the reader's own. */
const OWN_SCROLL_MS = 600;

export function useFoldOnScroll(scroller: RefObject<HTMLElement | null>, enabled: boolean, resetKey: string): [folded: boolean, unfold: () => void] {
  const [folded, setFolded] = useState(false);
  const last = useRef(0);
  const touched = useRef(0);

  // Another list (words or phrases, a search, another order or level) starts with its bars open.
  useEffect(() => setFolded(false), [resetKey, enabled]);

  useEffect(() => {
    const element = scroller.current;
    if (!element || !enabled) return;
    last.current = element.scrollTop;
    const own = () => (touched.current = Date.now());
    const onScroll = () => {
      const top = element.scrollTop;
      const moved = top - last.current;
      if (Math.abs(moved) < STEP_PX) return;
      last.current = top;
      if (moved < 0 || top <= 0) setFolded(false);
      else if (top > FOLD_BELOW_PX && Date.now() - touched.current < OWN_SCROLL_MS) setFolded(true);
    };
    element.addEventListener('scroll', onScroll, { passive: true });
    element.addEventListener('touchmove', own, { passive: true });
    element.addEventListener('wheel', own, { passive: true });
    return () => {
      element.removeEventListener('scroll', onScroll);
      element.removeEventListener('touchmove', own);
      element.removeEventListener('wheel', own);
    };
  }, [scroller, enabled]);

  return [folded, () => setFolded(false)];
}
