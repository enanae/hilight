/**
 * The phone's back gesture (Android's swipe from the edge, or its back button) closes what is open over the page,
 * as it does in an installed app, instead of leaving HiLight. While `open`, one history entry of the app's own sits
 * on top; going back pops it and `close` runs. Closed any other way, the entry is taken off again, so the history
 * holds no stale steps.
 */
import { useEffect, useRef } from 'preact/hooks';

const MARK = 'hilight-open';

/** Whether the history's current entry is one this module put there. */
const ownEntry = () => (history.state as { [MARK]?: boolean } | null)?.[MARK] === true;

/** While `open`, a step back closes it (`close` is read when that happens). */
export function useBackCloses(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    if (!ownEntry()) history.pushState({ [MARK]: true }, '');
    let wentBack = false;
    const onPopState = () => {
      wentBack = true;
      latest.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (!wentBack && ownEntry()) history.back();
    };
  }, [open]);
}
