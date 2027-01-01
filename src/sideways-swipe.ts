/**
 * The one rule for a finger's sideways swipe on something the page can also scroll past: a Sort or Practice card, a
 * message, a page of Settings. The thing swiped lets the browser keep the scroll up and down (touch-action: pan-y),
 * and decides from the finger's first few pixels whether the move is its swipe or the page's scroll:
 *
 * - under SIDEWAYS_START_PX in both directions, nothing is decided yet;
 * - then it is a swipe when its move up or down is at most `lean` times its move sideways (1: at most 45° from
 *   level; a card that may drift takes 1.5, a page turn 0.5), else a scroll, which is the browser's for the rest of
 *   the touch.
 *
 * Once it is a swipe, the touch is the swipe's alone: every touchmove is cancelled, so that the browser cannot start
 * a scroll under it. Safari on an iPhone starts a scroll as soon as a finger that came down on a pan-y box drifts up
 * or down, even in the middle of a sideways swipe, and then cancels the swipe's pointer (Ane, 8 Dec: swiping a Sort
 * card right scrolled instead). Pointer events cannot stop that; only a cancelled touchmove does. The pointermove of a
 * movement comes before its touchmove, so the move that decides is cancelled too.
 */

/** A finger moved less than this in both directions has not chosen a direction yet. */
export const SIDEWAYS_START_PX = 8;

/** What a finger's move from where it came down is so far: not decided, a sideways swipe, or the page's scroll. */
export function sidewaysOrScroll(dx: number, dy: number, lean = 1): 'undecided' | 'sideways' | 'scroll' {
  if (Math.abs(dx) < SIDEWAYS_START_PX && Math.abs(dy) < SIDEWAYS_START_PX) return 'undecided';
  return Math.abs(dx) * lean >= Math.abs(dy) ? 'sideways' : 'scroll';
}

/**
 * Cancel the touchmoves on `element` while `swiping()` says a sideways swipe is under way. Something inside it that has
 * the finger already (a phrase being selected) has cancelled them itself: then `taken` is told. Returns the way to stop.
 */
export function keepSwipeFromScrolling(element: HTMLElement, swiping: () => boolean, taken?: () => void): () => void {
  const hold = (event: TouchEvent) => {
    if (event.defaultPrevented) taken?.();
    else if (event.cancelable && swiping()) event.preventDefault();
  };
  // Not passive: it cancels the touch's scrolling.
  element.addEventListener('touchmove', hold, { passive: false });
  return () => element.removeEventListener('touchmove', hold);
}
