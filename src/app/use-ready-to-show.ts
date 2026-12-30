/**
 * When a place comes in: once it knows what it shows, so that nothing in it is moved by what is read a moment later. It
 * waits no longer than a wait goes unseen (WAIT_SHOWN_MS); then it comes in with what it has.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { WAIT_SHOWN_MS } from './use-arrives-after-wait';

/** Whether the place that is `open` is to be shown. Once it is, it stays so until it closes. */
export function useReadyToShow(open: boolean, known: boolean): boolean {
  const shown = useRef(false);
  const [, waited] = useState(0);
  shown.current = open && (shown.current || known);
  const ready = shown.current;
  useEffect(() => {
    if (!open || ready) return;
    const timer = setTimeout(() => {
      shown.current = true;
      waited((times) => times + 1);
    }, WAIT_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [open, ready]);
  return ready;
}
