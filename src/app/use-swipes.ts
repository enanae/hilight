/**
 * The swipes a component's box answers to: down to close (swipe-close.ts), up to a whole page (pull-up.ts), and
 * sideways to put a message away (components/swipe-away.ts). What follows the finger is fetched once such a box is
 * open: a finger comes to it later than that, and the start page is drawn without waiting for it.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** Starts listening to the fingers on a box; returns what stops it. */
type Listen = (root: HTMLElement) => () => void;

/** Listens with what `fetch` brings while the box is mounted, or while `open` for a box drawn only then (the small sheets). */
function useSwipe(ref: RefObject<HTMLElement | null>, fetch: () => Promise<Listen>, open: boolean): void {
  useEffect(() => {
    const root = open ? ref.current : null;
    if (!root) return;
    let stop: (() => void) | null = null;
    let gone = false;
    fetch().then(
      (listen) => {
        if (!gone) stop = listen(root);
      },
      (error: unknown) => console.warn('[hilight] a swipe does nothing here; the buttons do:', error),
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [open]);
}

/** `act` as it was last drawn, for a listener that outlives the drawing. */
function useLatest(act: () => void): () => void {
  const latest = useRef(act);
  latest.current = act;
  return () => latest.current();
}

export function useSwipeDownToClose(ref: RefObject<HTMLElement | null>, close: () => void, open = true): void {
  const latest = useLatest(close);
  useSwipe(ref, async () => {
    const { listenForSwipeDown } = await import('./swipe-close');
    return (root) => listenForSwipeDown(root, latest);
  }, open);
}

export function usePullUp(ref: RefObject<HTMLElement | null>, open = true): void {
  useSwipe(ref, async () => (await import('./pull-up')).listenForPullUp, open);
}

export function useSwipeAway(ref: RefObject<HTMLElement | null>, putAway: () => void): void {
  const latest = useLatest(putAway);
  useSwipe(ref, async () => {
    const { listenForSwipeAway } = await import('./components/swipe-away');
    return (root) => listenForSwipeAway(root, latest);
  }, true);
}
