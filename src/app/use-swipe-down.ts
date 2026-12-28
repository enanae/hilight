/**
 * Swipe down to close (swipe-close.ts), for a component's box. What follows the finger is fetched once such a box is
 * open: a finger comes to it later than that, and the start page is drawn without waiting for it.
 */
import { useEffect, useRef } from 'preact/hooks';

/**
 * listenForSwipeDown while the box is mounted, or while `open` for a box drawn only then (the desk, the small sheets).
 * `close` is read at each swipe.
 */
export function useSwipeDownToClose(ref: { readonly current: HTMLElement | null }, close: () => void, open = true): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const root = open ? ref.current : null;
    if (!root) return;
    let stop: (() => void) | null = null;
    let gone = false;
    import('./swipe-close').then(
      ({ listenForSwipeDown }) => {
        if (!gone) stop = listenForSwipeDown(root, () => latest.current());
      },
      (error: unknown) => console.warn('[hilight] a swipe down does not close this; its Close button does:', error),
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [open]);
}
