import { useReadyToShow } from './use-ready-to-show';
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { pageArrives, pageLeaves, pageStaysUnder } from '../page-card';
import { modal, vocabularyLayUnder } from './what-is-open';

/** The class that opens a panel that comes in by a CSS transition (contents.css, vocab-panel.css, panel-frame.css). */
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
  // Worked out closed, with nothing moving, before it opens again: the change the transition moves through. Only the
  // panel itself: its contents are skipped (content-visibility), so that they are worked out once, open, and not first
  // closed and then all over again (a closed panel is hidden, and showing it restyles every row: Vocabulary's rows took
  // 300 ms at 4x slower, twice).
  panel.style.contentVisibility = 'hidden';
  void getComputedStyle(panel).transform;
  panel.style.removeProperty('content-visibility');
  panel.style.removeProperty('transition');
  panel.classList.add(OPEN);
}

/**
 * On a phone, where such a panel is a whole page (Vocabulary), its card slides on to the table as it opens and off it
 * as it closes (page-card.ts); on a computer the stylesheet's transition moves it. Until what it opens on is `known`, its
 * card would come in with the title of something else, or with rows that are moved a moment later. Under Practice it
 * stands still, both as that comes up over it and as it goes down off it. Returns whether it is shown yet (useReadyToShow).
 */
export function usePageCard(open: boolean, panel: RefObject<HTMLElement | null>, known: boolean): boolean {
  const layUnder = vocabularyLayUnder.value;
  const ready = useReadyToShow(open, known || layUnder);
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (open === wasOpen.current || (open && !ready) || !panel.current) return;
    wasOpen.current = open;
    if (open) {
      if (!layUnder) pageArrives(panel.current);
    } else if (modal.peek() === 'practice') pageStaysUnder(panel.current);
    else pageLeaves(panel.current);
  }, [open, ready]);
  return ready;
}
