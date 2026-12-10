/**
 * Ane's rule, kept for every scrolling panel at once rather than screen by screen (snag audit, root cause RC1): a
 * button just pressed, if it is still on screen, stays exactly under the finger or the pointer. When a press makes
 * something appear or go above the button inside a scrolling panel (a new level card above "+ Add a level", an
 * entry opening above a row, an editor closing), the panel is scrolled by as much as the button moved, for the
 * moments while the press's change is laid out. The book's own scroller is left alone: its buttons keep their place
 * by their own rules (press-in-place.e2e.mjs).
 *
 * A press that makes a panel shorter while it is scrolled to (or near) its end, such as closing an open level card at
 * the foot of Settings, cannot be answered by scrolling alone: the browser has already pulled the panel down, because
 * there is nothing left below to scroll to. Then the panel gets room at its foot (`room`), just enough to scroll back
 * to where the button was. That room shrinks as the reader scrolls back up and is gone once it is no longer needed.
 */

/** How long after a press its change may still move the button: a render, a fetch from storage, an animation's start. */
const WATCH_MS = 600;
/** Moves this small are rounding. */
const TOLERANCE_PX = 1;

const PRESSABLE = 'button, [role="button"], [role="radio"], [role="tab"], label, input[type="radio"], input[type="checkbox"]';

/** The nearest ancestor that scrolls up and down, or null. */
function scrollerOf(element: Element): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === 'auto' || overflowY === 'scroll') && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

/** Extra room given at the foot of a panel, in px, and the panel's own inline bottom padding to put back after. */
const rooms = new WeakMap<HTMLElement, { px: number; inline: string; base: number }>();

function setRoom(scroller: HTMLElement, px: number): void {
  const room = rooms.get(scroller);
  if (!room) return;
  room.px = Math.max(0, Math.round(px));
  if (room.px === 0) {
    scroller.style.paddingBottom = room.inline;
    scroller.removeEventListener('scroll', onRoomScroll);
    rooms.delete(scroller);
    return;
  }
  scroller.style.paddingBottom = `${room.base + room.px}px`;
}

/** Room past the panel's own content is only kept for as much as the view still shows of it. */
function onRoomScroll(event: Event): void {
  const scroller = event.currentTarget as HTMLElement;
  const room = rooms.get(scroller);
  if (!room) return;
  const ownHeight = scroller.scrollHeight - room.px;
  const needed = scroller.scrollTop + scroller.clientHeight - ownHeight;
  if (needed < room.px - TOLERANCE_PX) setRoom(scroller, needed);
}

/** Scroll `scroller` to `top`, giving it room at its foot first if it is not tall enough to get there. */
function scrollTo(scroller: HTMLElement, top: number): void {
  const most = scroller.scrollHeight - scroller.clientHeight;
  if (top > most + TOLERANCE_PX) {
    let room = rooms.get(scroller);
    if (!room) {
      room = { px: 0, inline: scroller.style.paddingBottom, base: parseFloat(getComputedStyle(scroller).paddingBottom) || 0 };
      rooms.set(scroller, room);
      scroller.addEventListener('scroll', onRoomScroll, { passive: true });
    }
    setRoom(scroller, room.px + top - most);
  }
  scroller.scrollTop = top;
}

/** The watch of the last press, ended when another press starts its own (a label's click also clicks its input). */
let endWatch: (() => void) | null = null;
/** The button the watch keeps in place, while it does. */
let watched: Element | null = null;

/**
 * Whether a button just pressed inside `box` is being kept under the finger. Code that scrolls a panel to show
 * something (scroll-within.ts) leaves the panel alone then: on a laptop, a Contents entry pressed grew a line for its
 * progress and was scrolled 4 px up to show that line whole (surprise probe, 10 Dec).
 */
export function keptInPlaceWithin(box: Element): boolean {
  return watched !== null && watched.isConnected && box.contains(watched);
}

/** Keep the button pressed by `event` where it was, while its change is laid out. */
function keepInPlace(event: Event): void {
  const target = event.target instanceof Element ? event.target.closest(PRESSABLE) : null;
  if (!target) return;
  const scroller = scrollerOf(target);
  if (!scroller || scroller.closest('.epub-scroller')) return;
  // A label's click is followed by its input's: the label, the larger of the two, is the one under the finger.
  if (endWatch && target instanceof HTMLInputElement && target.labels?.length) return;
  endWatch?.();
  const top = target.getBoundingClientRect().top;
  const until = performance.now() + WATCH_MS;
  // The panel's place as this watch last left it: any other change is the reader's or the app's own scrolling
  // (a wheel, a flick, a scroll into view), and from then on the button's place is theirs to decide.
  let leftAt = scroller.scrollTop;
  let ended = false;
  const end = () => {
    ended = true;
    if (endWatch === end) {
      endWatch = null;
      watched = null;
    }
    document.removeEventListener('pointerdown', end, true);
    document.removeEventListener('keydown', end, true);
    scroller.removeEventListener('wheel', end);
    scroller.removeEventListener('touchmove', end);
  };
  endWatch = end;
  watched = target;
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
    if (gone || performance.now() >= until) return end();
    // The panel got shorter under a scroll at its end: the browser pulled it down. That is not the reader scrolling.
    const pulledDown = scroller.scrollTop < leftAt - TOLERANCE_PX && scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - TOLERANCE_PX;
    if (!pulledDown && Math.abs(scroller.scrollTop - leftAt) > TOLERANCE_PX) return end();
    const moved = box.top - top;
    if (Math.abs(moved) > TOLERANCE_PX) {
      scrollTo(scroller, scroller.scrollTop + moved);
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
