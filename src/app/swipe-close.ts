/**
 * Swipe down to close, for a panel or dialog on a touch screen (fix story S14: the close buttons at the top are out
 * of reach of a thumb). A finger that comes down where nothing under it is scrolled away from its top, and moves
 * down, mostly straight, takes the panel with it (option B of the native-feel proposal): let go far enough down, or
 * with a flick, and it carries on off the screen and closes; let go short of that and it springs back. A finger on a
 * list that can scroll always scrolls it, even at its top (Ane, 10 Dec: Vocabulary closed when she meant to scroll
 * up): the swipe starts from what does not scroll, the handle, the title or the last row. A sideways move (a slider,
 * a row of filters) does nothing.
 */
import { useEffect, useRef } from 'preact/hooks';
import { FingerSpeed, springFrames } from './drag-motion';
import { PULLED_UP, showsHandle } from './pull-up';
import { canAnimate } from '../motion';
import { isWholePage, PageCard } from '../page-card';

/** How far down a finger moves to close. */
export const SWIPE_PX = 90;
/** The move must be at least this many times longer down than across. */
const STRAIGHTNESS = 2;
/** A move shorter than this has not chosen a direction yet. */
const SLOP_PX = 8;
/** A release this fast downwards, in px per ms, closes from a shorter move, as a flick. */
const FLICK_SPEED = 0.5;
/** The least a flick must have moved, so that a jolt of the hand does not close. */
const FLICK_LEAST_PX = 30;
/** The share of its spring at which a leaving panel is off the screen and closes. */
const LEAVE_SHARE = 0.9;
/** How long a closed panel stays drawn off the screen, for its own closing (a slide sideways) to finish unseen. */
const OFF_SCREEN_MS = 400;

/**
 * Whether `target` or any box between it and `root` can scroll up and down: a finger there means to scroll, and a
 * pull down at the list's top is a scroll up that went one line too far, not a wish to close.
 */
function inScroller(target: EventTarget | null, root: HTMLElement): boolean {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) return true;
    if (node === root) break;
  }
  return false;
}

/** Whether `target` or any box between it and `root` is scrolled down from its top. */
function scrolledAwayFromTop(target: EventTarget | null, root: HTMLElement): boolean {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    if (node.scrollTop > 0) return true;
    if (node === root) break;
  }
  return false;
}

/**
 * Only a panel that shows its handle (the bar at its top), or a whole page on a phone, is swiped down. A place in the column beside the book, on a
 * tablet as on a computer, has none: there a swipe down is a scroll, and closed Sort while its list was being
 * scrolled on an iPad (R21, stefan-4).
 */
function swipesDown(root: HTMLElement): boolean {
  // A page on a phone has no handle drawn (style guide 2.10), and its title closes it: a place's page, or a low sheet
  // pulled up into one, whose title brings it back down (pull-up.ts).
  return root.classList.contains(PULLED_UP) || showsHandle(root) || isPhonePage(root);
}

/** A place opened as a whole page over the book on a phone (Modal.tsx gives it a handle, hidden there). */
function isPhonePage(root: HTMLElement): boolean {
  return root.matches('.modal.frame-modal.frame-page:not(.frame-low)') && root.querySelector(':scope > .frame-handle') !== null;
}

/** A form field takes a finger's moves for itself (a range slider, a text being selected). */
function inField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

const lowered = (px: number): Keyframe => ({ translate: `0 ${px}px` });

/** Whether a release after a move `down` px, at `speed` px per ms, closes. */
export function swipeCloses(down: number, speed: number): boolean {
  return down >= SWIPE_PX || (speed > FLICK_SPEED && down >= FLICK_LEAST_PX);
}

/** The touches that came down in a panel that a swipe closes: the innermost one hears each first, and keeps it. */
const taken = new WeakSet<TouchEvent>();

/** Close `root` on a finger's swipe down; returns a function that stops listening. */
export function listenForSwipeDown(root: HTMLElement, close: () => void): () => void {
  /** The press: where it came down, and once it goes down straight, the panel follows it. */
  let press: { x: number; y: number; following: boolean; down: number; speed: FingerSpeed } | null = null;

  /** A dialog dims the page behind it (dialogs.css, .modal::backdrop); a panel does not. */
  const dims = root instanceof HTMLDialogElement;
  /** The panel's height, measured once a drag starts: measured at each move, the browser laid the page out each time. */
  let height = 1;
  /** A whole page's card, which alone follows the finger: the table it lies on stays (page-card.ts). */
  let card: PageCard | null = null;
  /**
   * The panel `down` px below its place, and the dimmed page behind a dialog lighter by as much. Only a dialog is given
   * the share: set on a panel, the property was inherited by everything in it, and restyled it at each move.
   */
  const follow = (down: number) => {
    if (card) return card.moveTo(down);
    root.style.translate = `0 ${down}px`;
    if (dims) root.style.setProperty('--swipe-down', String(Math.min(1, down / height)));
  };
  const rest = () => {
    card?.rest();
    card = null;
    root.style.translate = '';
    root.style.removeProperty('--swipe-down');
  };

  function onStart(event: TouchEvent): void {
    const touch = event.touches[0];
    press = null;
    // A sheet inside a place (Practice's definitions): the finger is the sheet's, never the place's under it as well.
    if (taken.has(event) || !swipesDown(root)) return;
    taken.add(event);
    if (event.touches.length !== 1 || !touch || inField(event.target) || inScroller(event.target, root)) return;
    press = { x: touch.clientX, y: touch.clientY, following: false, down: 0, speed: new FingerSpeed() };
    press.speed.add(touch.clientY, event.timeStamp);
  }

  function onMove(event: TouchEvent): void {
    const touch = event.touches[0];
    if (!press || !touch) return;
    const down = touch.clientY - press.y;
    const across = Math.abs(touch.clientX - press.x);
    if (!press.following) {
      // A list that has scrolled since the finger came down is the finger's to scroll.
      if (scrolledAwayFromTop(event.target, root)) return void (press = null);
      if (Math.max(Math.abs(down), across) < SLOP_PX) return;
      // Up or sideways first: not a swipe to close.
      if (down < across * STRAIGHTNESS) return void (press = null);
      press.following = true;
      height = Math.max(1, root.getBoundingClientRect().height);
      if (isWholePage(root)) card = PageCard.lift(root);
    }
    // The panel is the finger's now: the list under it does not also bounce.
    if (event.cancelable) event.preventDefault();
    press.down = Math.max(0, down);
    press.speed.add(touch.clientY, event.timeStamp);
    follow(press.down);
  }

  function onEnd(event: TouchEvent): void {
    const ended = press;
    press = null;
    if (!ended?.following) return;
    const touch = event.changedTouches?.[0];
    const speed = touch ? ended.speed.at(touch.clientY, event.timeStamp) : 0;
    const closes = event.type !== 'touchcancel' && swipeCloses(ended.down, speed);
    // A low sheet pulled all the way up (pull-up.ts) comes back down to its own height first, as on an iPhone.
    if (closes && root.classList.contains(PULLED_UP)) {
      root.classList.remove(PULLED_UP);
      rest();
    } else if (closes) leave(ended.down, speed);
    else springBack(ended.down, speed);
  }

  /** On at the finger's speed until off the screen, then closed; drawn there until the panel's own closing is done. */
  function leave(from: number, speed: number): void {
    if (!canAnimate(root)) {
      rest();
      return close();
    }
    // Where its top is just below the screen; the spring is aimed a little further, so that it is off the screen,
    // and closed, at LEAVE_SHARE of its way rather than in its slow last stretch.
    const off = from + innerHeight - (card?.top() ?? root.getBoundingClientRect().top) + 8;
    const { frames, duration } = springFrames(from, from + (off - from) / LEAVE_SHARE, speed, lowered, LEAVE_SHARE);
    if (card) {
      const sent = card;
      card = null;
      return sent.release(frames, duration, true, () => {
        close();
        setTimeout(() => sent.rest(), OFF_SCREEN_MS);
      });
    }
    rest();
    // The page behind a dialog shows undimmed as the dialog goes.
    if (dims) root.style.setProperty('--swipe-down', '1');
    const out = root.animate(frames, { duration, fill: 'forwards' });
    out.onfinish = () => {
      close();
      setTimeout(() => {
        out.cancel();
        root.style.removeProperty('--swipe-down');
      }, OFF_SCREEN_MS);
    };
  }

  /** Back to where it was, from where the finger left it. */
  function springBack(from: number, speed: number): void {
    if (!canAnimate(root) || from <= 0) return rest();
    if (card) {
      const back = card;
      card = null;
      const { frames, duration } = springFrames(from, 0, speed, lowered);
      return back.release(frames, duration, false, () => back.rest());
    }
    rest();
    const { frames, duration } = springFrames(from, 0, speed, lowered);
    if (duration > 0) root.animate(frames, { duration });
  }

  root.addEventListener('touchstart', onStart, { passive: true });
  // Not passive: once the panel follows the finger, the move is not also a scroll.
  root.addEventListener('touchmove', onMove, { passive: false });
  root.addEventListener('touchend', onEnd, { passive: true });
  root.addEventListener('touchcancel', onEnd, { passive: true });
  return () => {
    root.removeEventListener('touchstart', onStart);
    root.removeEventListener('touchmove', onMove);
    root.removeEventListener('touchend', onEnd);
    root.removeEventListener('touchcancel', onEnd);
    rest();
  };
}

/**
 * listenForSwipeDown for a component's box while it is mounted, or while `open` for a box drawn only then (the desk,
 * the small sheets). `close` is read at each swipe.
 */
export function useSwipeDownToClose(ref: { readonly current: HTMLElement | null }, close: () => void, open = true): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const root = open ? ref.current : null;
    return root ? listenForSwipeDown(root, () => latest.current()) : undefined;
  }, [open]);
}
