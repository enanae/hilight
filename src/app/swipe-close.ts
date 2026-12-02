/**
 * Swipe down to close, for a panel or dialog on a touch screen (fix story
 * S14: the close buttons at the top are out of reach of a thumb). A finger
 * that comes down where nothing under it is scrolled away from its top, and
 * moves down by SWIPE_PX, mostly straight, closes it when it lifts. A finger
 * on a list scrolled down scrolls the list as before; a sideways move (a
 * slider, a row of filters) does nothing.
 */
import { useEffect, useRef } from 'preact/hooks';

/** How far down a finger moves to close. */
export const SWIPE_PX = 90;
/** The move must be at least this many times longer down than across. */
const STRAIGHTNESS = 2;

/** Whether `target` or any box between it and `root` is scrolled down from its top. */
function scrolledAwayFromTop(target: EventTarget | null, root: HTMLElement): boolean {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    if (node.scrollTop > 0) return true;
    if (node === root) break;
  }
  return false;
}

/** A form field takes a finger's moves for itself (a range slider, a text being selected). */
function inField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

/** Close `root` on a finger's swipe down; returns a function that stops listening. */
export function listenForSwipeDown(root: HTMLElement, close: () => void): () => void {
  let start: { x: number; y: number } | null = null;
  let last: { x: number; y: number } | null = null;

  function onStart(event: TouchEvent): void {
    const touch = event.touches[0];
    start = last = null;
    if (event.touches.length !== 1 || !touch || inField(event.target) || scrolledAwayFromTop(event.target, root)) return;
    start = last = { x: touch.clientX, y: touch.clientY };
  }
  function onMove(event: TouchEvent): void {
    const touch = event.touches[0];
    if (!start || !touch) return;
    // A list that has scrolled since the finger came down is the finger's to scroll.
    if (scrolledAwayFromTop(event.target, root)) start = null;
    else last = { x: touch.clientX, y: touch.clientY };
  }
  function onEnd(): void {
    if (start && last) {
      const down = last.y - start.y;
      const across = Math.abs(last.x - start.x);
      if (down >= SWIPE_PX && down >= across * STRAIGHTNESS) close();
    }
    start = last = null;
  }

  const options = { passive: true } as const;
  root.addEventListener('touchstart', onStart, options);
  root.addEventListener('touchmove', onMove, options);
  root.addEventListener('touchend', onEnd, options);
  root.addEventListener('touchcancel', onEnd, options);
  return () => {
    root.removeEventListener('touchstart', onStart);
    root.removeEventListener('touchmove', onMove);
    root.removeEventListener('touchend', onEnd);
    root.removeEventListener('touchcancel', onEnd);
  };
}

/** listenForSwipeDown for a component's box while it is mounted. `close` is read at each swipe. */
export function useSwipeDownToClose(ref: { readonly current: HTMLElement | null }, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const root = ref.current;
    return root ? listenForSwipeDown(root, () => latest.current()) : undefined;
  }, []);
}
