/**
 * Ane's rule, kept for every scrolling panel at once rather than screen by screen (snag audit, root cause RC1): a
 * button just pressed, if it is still on screen, stays exactly under the finger or the pointer. When a press makes
 * something appear or go above the button inside a scrolling panel (a new level card above "+ Add a level", an
 * entry opening above a row, an editor closing), the panel is scrolled by as much as the button moved, for the
 * moments while the press's change is laid out. The book's own scroller is left alone: its buttons keep their place
 * by their own rules (press-in-place.e2e.mjs).
 */

/** How long after a press its change may still move the button: a render, a fetch from storage, an animation's start. */
const WATCH_MS = 600;
/** Moves this small are rounding. */
const TOLERANCE_PX = 1;

const PRESSABLE = 'button, [role="button"], [role="radio"], [role="tab"], [role="switch"]';

/** The nearest ancestor that scrolls up and down, or null. */
function scrollerOf(element: Element): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === 'auto' || overflowY === 'scroll') && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

/** Keep the button pressed by `event` where it was, while its change is laid out. */
function keepInPlace(event: Event): void {
  const target = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
  if (!target) return;
  const scroller = scrollerOf(target);
  if (!scroller || scroller.closest('.epub-scroller')) return;
  const top = target.getBoundingClientRect().top;
  const until = performance.now() + WATCH_MS;
  // The panel's place as this watch last left it: any other change is the reader's or the app's own scrolling
  // (a wheel, a flick, a scroll into view), and from then on the button's place is theirs to decide.
  let leftAt = scroller.scrollTop;
  let ended = false;
  const end = () => {
    ended = true;
    document.removeEventListener('pointerdown', end, true);
    document.removeEventListener('keydown', end, true);
    scroller.removeEventListener('wheel', end);
    scroller.removeEventListener('touchmove', end);
  };
  // The next press starts its own watch.
  document.addEventListener('pointerdown', end, true);
  document.addEventListener('keydown', end, true);
  scroller.addEventListener('wheel', end, { passive: true });
  scroller.addEventListener('touchmove', end, { passive: true });
  const check = () => {
    if (ended) return;
    const box = target.getBoundingClientRect();
    // A button replaced by another, or gone from view (a page turned, a panel slid away): nothing to keep.
    const gone = !target.isConnected || box.height === 0;
    if (gone || Math.abs(scroller.scrollTop - leftAt) > TOLERANCE_PX || performance.now() >= until) return end();
    const moved = box.top - top;
    if (Math.abs(moved) > TOLERANCE_PX) {
      scroller.scrollTop += moved;
      leftAt = scroller.scrollTop;
    }
    requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

/** Start keeping pressed buttons in place in every scrolling panel; called once when the app starts. */
export function keepPressedButtonsInPlace(): void {
  document.addEventListener('click', keepInPlace, true);
}
