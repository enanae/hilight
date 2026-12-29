/**
 * A low sheet pulled all the way up (guidelines round, BEFORE/DURING/AFTER, Ane 8 Dec): a finger on its handle or title
 * makes it as tall as the finger is high, up to a page that covers the screen, for focus (sorting, a long Contents). A
 * page has no handle (style guide 2.10): a finger on its title takes it back down to its own height the same way, and
 * a second swipe down closes it (swipe-close.ts). Let go, the sheet goes on at the finger's speed to the height it was
 * pulled towards, or back when it was pulled only a little (Ane, 29 Dec 2026; before, it became a page in one frame).
 * Only a sheet that shows its handle is pulled up: in the column beside the book (a tablet) a sheet stays as it is.
 */
import { useEffect } from 'preact/hooks';
import { FingerSpeed, springFrames } from '../drag-motion';
import { canAnimate } from '../motion';

/** The class a sheet wears while pulled up. */
export const PULLED_UP = 'pulled-up';
/** The class it wears on its way between its two heights (panel-frame.css). */
const BETWEEN = 'between-heights';
/** How far a finger moves the sheet for it to go on to its other height. */
const PULL_PX = 40;
/** A release this fast, in px per ms, goes on from a shorter pull, as a flick. */
const FLICK_SPEED = 0.5;
/** A move shorter than this has not chosen a direction yet. */
const SLOP_PX = 8;

/** The sheet's two heights: its own, and the one at which its title stands where the page's title does. */
interface Heights {
  low: number;
  page: number;
}

/** Whether a sheet let go `pulled` px towards its other height, at `speed` px per ms that way, goes on to it. */
export function goesOn(pulled: number, speed: number): boolean {
  return pulled >= PULL_PX || (speed > FLICK_SPEED && pulled >= SLOP_PX);
}

/** Measured by drawing `root` as each for a moment, before the next frame; it is left as the low sheet. */
function heightsOf(root: HTMLElement): Heights {
  const title = root.querySelector('.frame-head')!;
  const titleMiddle = () => {
    const { top, height } = title.getBoundingClientRect();
    return top + height / 2;
  };
  root.classList.add(PULLED_UP);
  const onPage = titleMiddle();
  root.classList.remove(PULLED_UP);
  const low = root.getBoundingClientRect().height;
  return { low, page: low + titleMiddle() - onPage };
}

/** Let a finger pull `root` up and down between its two heights; returns a function that stops listening. */
export function listenForPullUp(root: HTMLElement): () => void {
  /** The finger on the sheet; `from` is how tall the sheet was under it, once it pulls. */
  let press: { x: number; y: number; from: number | null; speed: FingerSpeed } | null = null;
  let heights: Heights = { low: 0, page: 0 };
  /** The height it was let go towards or last rested at. */
  let up = false;
  let settling: Animation | null = null;

  const drawAt = (height: number) => (root.style.height = `${height}px`);
  const rest = () => {
    settling = null;
    root.classList.remove(BETWEEN);
    root.style.removeProperty('height');
    root.classList.toggle(PULLED_UP, up);
  };
  /** The sheet, at rest or on its way, is the finger's from the height it has now. */
  const take = () => {
    if (settling) {
      const now = root.getBoundingClientRect().height;
      settling.cancel();
      settling = null;
      return drawAt(now), now;
    }
    heights = heightsOf(root);
    root.classList.add(BETWEEN);
    return up ? heights.page : heights.low;
  };

  const onStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    press = null;
    if (event.touches.length !== 1 || !touch || !(event.target instanceof Element)) return;
    if (!event.target.closest('.frame-handle, .frame-head') || !(up || showsHandle(root))) return;
    press = { x: touch.clientX, y: touch.clientY, from: settling ? take() : null, speed: new FingerSpeed() };
    press.speed.add(touch.clientY, event.timeStamp);
  };

  const onMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!press || !touch) return;
    const raised = press.y - touch.clientY;
    if (press.from === null) {
      const across = Math.abs(touch.clientX - press.x);
      if (Math.max(Math.abs(raised), across) < SLOP_PX) return;
      // Sideways, or away from its other height: not a pull. A low sheet pulled down closes (swipe-close.ts).
      if (Math.abs(raised) < across || raised > 0 === up) return void (press = null);
      press.from = take();
    }
    if (event.cancelable) event.preventDefault();
    press.speed.add(touch.clientY, event.timeStamp);
    drawAt(Math.min(heights.page, Math.max(heights.low, press.from + raised)));
  };

  const onEnd = (event: TouchEvent) => {
    const ended = press;
    press = null;
    if (!ended || ended.from === null) return;
    const touch = event.changedTouches[0];
    // Upwards, as the height grows.
    const speed = touch ? -ended.speed.at(touch.clientY, event.timeStamp) : 0;
    const height = root.getBoundingClientRect().height;
    const { low, page } = heights;
    if (event.type !== 'touchcancel' && (up ? goesOn(page - height, -speed) : goesOn(height - low, speed))) up = !up;
    if (!canAnimate(root)) return rest();
    const to = up ? page : low;
    const { frames, duration } = springFrames(height, to, speed, (px) => ({ height: `${Math.min(page, Math.max(low, px))}px` }));
    drawAt(to);
    settling = root.animate(frames, { duration });
    settling.onfinish = rest;
  };

  root.addEventListener('touchstart', onStart, { passive: true });
  // Not passive: a move that pulls the sheet does not also scroll.
  root.addEventListener('touchmove', onMove, { passive: false });
  root.addEventListener('touchend', onEnd, { passive: true });
  root.addEventListener('touchcancel', onEnd, { passive: true });
  return () => {
    root.removeEventListener('touchstart', onStart);
    root.removeEventListener('touchmove', onMove);
    root.removeEventListener('touchend', onEnd);
    root.removeEventListener('touchcancel', onEnd);
    settling?.cancel();
    up = false;
    rest();
  };
}

/** listenForPullUp for a component's box while it is mounted, or while `open`. */
export function usePullUp(ref: { readonly current: HTMLElement | null }, open = true): void {
  useEffect(() => {
    const root = open ? ref.current : null;
    return root ? listenForPullUp(root) : undefined;
  }, [open]);
}

/** Whether `root` shows its handle: a low sheet on a phone, not a column beside the book. */
export function showsHandle(root: HTMLElement): boolean {
  const handle = root.querySelector(':scope > .frame-handle');
  return handle !== null && getComputedStyle(handle).display !== 'none';
}
