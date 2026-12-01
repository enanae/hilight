import { useEffect, useRef, useState } from 'preact/hooks';

/** A region is in the page for at least this long, empty, before its first text: a screen reader hears only changes to a region it already knows. */
export const LIVE_SETTLE_MS = 150;

/**
 * A polite live region, hidden from sight, whose text is swapped in place. It
 * is drawn empty and takes its text only after LIVE_SETTLE_MS, so that a region
 * which appears together with its first message (in a popup that has just
 * opened, say) still has that message heard. `id` and `role` as for any element.
 */
export function LiveRegion({ text, id, class: className = 'visually-hidden', role }: { text: string | null; id?: string; class?: string; role?: 'status' }) {
  const born = useRef(typeof performance !== 'undefined' ? performance.now() : 0);
  const [shown, setShown] = useState('');
  useEffect(() => {
    const next = text ?? '';
    const wait = Math.max(0, born.current + LIVE_SETTLE_MS - performance.now());
    if (wait === 0) {
      setShown(next);
      return;
    }
    const timer = setTimeout(() => setShown(next), wait);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <div id={id} class={className} role={role} aria-live="polite" aria-atomic="true">
      {shown}
    </div>
  );
}
