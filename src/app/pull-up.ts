/**
 * A low sheet pulled all the way up (guidelines round, BEFORE/DURING/AFTER, Ane 8 Dec): a finger that comes down on its
 * handle or title and moves up far enough, or flicks up, makes the sheet a page that covers the screen, for focus
 * (sorting, a long Contents). A page has no handle (style guide 2.10): a swipe down from its title brings it back to
 * its own height (swipe-close.ts), and a second swipe down closes it. Only a sheet that shows its handle is pulled up:
 * in the column beside the book (a tablet) a sheet stays as it is.
 */
import { useEffect } from 'preact/hooks';

/** The class a sheet wears while pulled up. */
export const PULLED_UP = 'pulled-up';
/** How far up a finger moves to pull the sheet up. */
const PULL_PX = 40;

/** Whether a finger's move from `start` to `now` (client y) pulls a sheet up. */
export function pullsUp(start: number, now: number): boolean {
  return start - now >= PULL_PX;
}

/** Pull `root` up on a finger's swipe up from its handle or title row; returns a function that stops listening. */
export function listenForPullUp(root: HTMLElement): () => void {
  let from: number | null = null;
  const onStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    const grip = event.target instanceof Element && event.target.closest('.frame-handle, .frame-head') !== null && showsHandle(root);
    from = event.touches.length === 1 && touch && grip && !root.classList.contains(PULLED_UP) ? touch.clientY : null;
  };
  const onMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (from === null || !touch || !pullsUp(from, touch.clientY)) return;
    from = null;
    root.classList.add(PULLED_UP);
  };
  root.addEventListener('touchstart', onStart, { passive: true });
  root.addEventListener('touchmove', onMove, { passive: true });
  return () => {
    root.removeEventListener('touchstart', onStart);
    root.removeEventListener('touchmove', onMove);
    root.classList.remove(PULLED_UP);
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
