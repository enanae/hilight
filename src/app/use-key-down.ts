/**
 * The keys a place takes while it is there. They work from the moment the place can be seen: a listener put on only
 * after the browser had drawn it (useEffect) missed a press in between, so that Space on Practice's first card did
 * nothing when it came quickly.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';

interface Where {
  /** Listened to on the window: ahead of the document, where the app's shortcuts are (shortcuts.ts). Else on the document. */
  window?: boolean;
  /** Before what has the focus gets the key. */
  capture?: boolean;
}

/** While `active`, each key pressed goes to `onKeyDown` (the latest one given is used). */
export function useKeyDown(active: boolean, onKeyDown: (event: KeyboardEvent) => void, where: Where = {}): void {
  const latest = useRef(onKeyDown);
  latest.current = onKeyDown;
  useLayoutEffect(() => {
    if (!active) return;
    const target: EventTarget = where.window ? window : document;
    const listener = (event: Event) => latest.current(event as KeyboardEvent);
    target.addEventListener('keydown', listener, where.capture);
    return () => target.removeEventListener('keydown', listener, where.capture);
  }, [active]);
}
