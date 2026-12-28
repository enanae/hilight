/**
 * Ane's rule, kept for every scrolling panel at once rather than screen by screen (snag audit, root cause RC1): a
 * button just pressed, if it is still on screen, stays exactly under the finger or the pointer. When a press makes
 * something appear or go above the button inside a scrolling panel (a new level card above "+ Add a level", an
 * entry opening above a row, an editor closing), the panel is scrolled by as much as the button moved, for the
 * moments while the press's change is laid out. The book's own scroller is left alone: its buttons keep their place
 * by their own rules (press-in-place.e2e.mjs). What holds a place here (holdPlace) is theirs too where something else
 * comes in the pressed button's place: at a chapter's end, Undo where Mark Known was (chapter-end.tsx).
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
export function scrollerOf(element: Element): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === 'auto' || overflowY === 'scroll') && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

interface Room {
  /** The element whose foot it is under, and that element's own bottom padding: inline, to put back after, and in px. */
  box: HTMLElement;
  inline: string;
  base: number;
  px: number;
  /** Where the scroll the room was made for ends, and where the scroller last was on its way there. */
  target: number;
  seen: number;
}

/** Extra room given at the foot of what a panel scrolls. */
const rooms = new WeakMap<HTMLElement, Room>();

function setRoom(scroller: HTMLElement, px: number): void {
  const room = rooms.get(scroller);
  if (!room) return;
  room.px = Math.max(0, Math.round(px));
  if (room.px === 0) {
    room.box.style.paddingBottom = room.inline;
    scroller.removeEventListener('scroll', onRoomScroll);
    rooms.delete(scroller);
    return;
  }
  room.box.style.paddingBottom = `${room.base + room.px}px`;
}

/** Room past the panel's own content is only kept for as much as the view still shows of it. */
function onRoomScroll(event: Event): void {
  const scroller = event.currentTarget as HTMLElement;
  const room = rooms.get(scroller);
  if (!room) return;
  const at = scroller.scrollTop;
  // On its way down to what the room was made for: the room is not in view yet, and still needed.
  if (at >= room.seen && at < room.target - TOLERANCE_PX) {
    room.seen = at;
    return;
  }
  room.target = 0;
  const ownHeight = scroller.scrollHeight - room.px;
  const needed = at + scroller.clientHeight - ownHeight;
  if (needed < room.px - TOLERANCE_PX) setRoom(scroller, needed);
}

/** Lets `scroller` scroll as far as `top`: room at the foot of `box`, if it is not tall enough to get there. */
export function makeRoomToScrollTo(scroller: HTMLElement, top: number, box: HTMLElement): void {
  const view = scroller.clientHeight;
  const most = scroller.scrollHeight - view;
  if (top > most + TOLERANCE_PX) {
    let room = rooms.get(scroller);
    // What had the room is gone from the panel, and its room with it (Practice's next card).
    if (!room?.box.isConnected) {
      scroller.removeEventListener('scroll', onRoomScroll);
      room = { box, px: 0, inline: box.style.paddingBottom, base: parseFloat(getComputedStyle(box).paddingBottom) || 0, target: 0, seen: 0 };
      rooms.set(scroller, room);
      scroller.addEventListener('scroll', onRoomScroll, { passive: true });
    }
    room.target = top;
    room.seen = scroller.scrollTop;
    setRoom(scroller, room.px + top - most);
    fillEmptySpace(scroller, room, top, view);
  }
}

/**
 * A panel that its content does not fill takes up new room without getting taller: more is given until it can scroll to
 * `top`, and what is over is taken back. A panel whose content makes way for the room (Sort beside the book) can never
 * scroll there, so a view and a scroll of room is the most it gets, and then all of it is taken back: with no such limit
 * the panel grew with its room, to millions of pixels, and Sort went blank (28 Dec 2026).
 */
function fillEmptySpace(scroller: HTMLElement, room: Room, top: number, view: number): void {
  const missing = () => top - (scroller.scrollHeight - scroller.clientHeight);
  // Whole pixels, as setRoom keeps the room: at 1,234.4 px it stopped at 1,234 for ever and the app froze (28 Dec 2026).
  const mostRoom = Math.floor(view + top);
  for (let more = top; missing() > TOLERANCE_PX && room.px < mostRoom; more *= 2) setRoom(scroller, Math.min(room.px + more, mostRoom));
  if (missing() > TOLERANCE_PX) setRoom(scroller, 0);
  else if (missing() < -TOLERANCE_PX) setRoom(scroller, room.px + missing());
}

function scrollTo(scroller: HTMLElement, top: number, box: HTMLElement): void {
  makeRoomToScrollTo(scroller, top, box);
  scroller.scrollTop = top;
}

interface Hold {
  scroller: HTMLElement;
  /** Where its top belongs on screen, in px. */
  top: number;
  /** What is held; null while it has not come yet. */
  find(): Element | null;
  forMs: number;
  /** What gets room at its foot when `scroller` cannot scroll far enough; the scroller itself when absent. */
  roomIn?(held: Element): HTMLElement | null;
  onEnd?(): void;
}

/**
 * Hold something at one place on screen while a press's change is laid out, by scrolling `scroller` as far as it moves,
 * until `forMs` have passed or the reader presses or scrolls. Returns what ends it sooner.
 */
export function holdPlace({ scroller, top, find, forMs, roomIn, onEnd }: Hold): () => void {
  const until = performance.now() + forMs;
  // The scroller's place as this hold last left it: any other change is the reader's or the app's own scrolling
  // (a wheel, a flick, a scroll into view), and from then on the place is theirs to decide.
  let leftAt = scroller.scrollTop;
  const over = new AbortController();
  const end = () => {
    if (over.signal.aborted) return;
    over.abort();
    onEnd?.();
  };
  const { signal } = over;
  // The next press starts its own hold.
  document.addEventListener('pointerdown', end, { capture: true, signal });
  document.addEventListener('keydown', end, { capture: true, signal });
  scroller.addEventListener('wheel', end, { passive: true, signal });
  scroller.addEventListener('touchmove', end, { passive: true, signal });
  const check = () => {
    if (signal.aborted) return;
    if (performance.now() >= until) return end();
    // The panel got shorter under a scroll at its end: the browser pulled it down. That is not the reader scrolling.
    const pulledDown = scroller.scrollTop < leftAt - TOLERANCE_PX && scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - TOLERANCE_PX;
    if (!pulledDown && Math.abs(scroller.scrollTop - leftAt) > TOLERANCE_PX) return end();
    const held = find();
    const moved = held ? held.getBoundingClientRect().top - top : 0;
    if (held && Math.abs(moved) > TOLERANCE_PX) {
      scrollTo(scroller, scroller.scrollTop + moved, roomIn?.(held) ?? scroller);
      leftAt = scroller.scrollTop;
    }
    requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
  return end;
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
  const end = holdPlace({
    scroller,
    top: target.getBoundingClientRect().top,
    find() {
      // A button replaced by another, or gone from view (a page turned, a panel slid away): nothing to keep.
      if (target.isConnected && target.getBoundingClientRect().height > 0) return target;
      end();
      return null;
    },
    forMs: WATCH_MS,
    roomIn: () => roomAbovePinnedBar(scroller),
    onEnd() {
      if (endWatch !== end) return;
      endWatch = null;
      watched = null;
    },
  });
  endWatch = end;
  watched = target;
}

/**
 * What gets the room at a panel's foot. A bar pinned there (position: sticky) stops where the panel's own padding
 * begins, so room in that padding would lift the bar off the panel's edge: the room then goes above the bar. In Practice
 * the bar stayed lifted for a whole session (first-hour visits, 25 Dec 2026).
 */
function roomAbovePinnedBar(scroller: HTMLElement): HTMLElement | null {
  for (let last = scroller.lastElementChild; last; last = last.lastElementChild) {
    if (getComputedStyle(last).position === 'sticky') return last.previousElementSibling as HTMLElement | null;
  }
  return null;
}

/**
 * Keep `held` where it is while a press inside it changes what stands above it, also in a panel that is not full: the
 * rule for every panel, above, watches only those that scroll already. `scroller` is the panel's scrolling part.
 */
export function holdUnderFinger(held: HTMLElement, scroller: HTMLElement): void {
  if (scrollerOf(held) !== null) return;
  holdPlace({ scroller, top: held.getBoundingClientRect().top, find: () => (held.isConnected ? held : null), forMs: WATCH_MS, roomIn: () => roomAbovePinnedBar(scroller) });
}

/** Start keeping pressed buttons in place in every scrolling panel; called once when the app starts. */
export function keepPressedButtonsInPlace(): void {
  document.addEventListener('click', keepInPlace, true);
}
