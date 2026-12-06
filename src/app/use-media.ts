/** Whether a media query matches now, kept up to date as the window changes. */
import { useEffect, useState } from 'preact/hooks';

/** A phone held upright: Vocabulary is a full page whose bars fold away while the list scrolls (story VT17). */
export const PHONE_UPRIGHT = '(max-width: 600px) and (min-height: 500.02px)';

/** A computer wide enough for Vocabulary's list and an open word side by side, the book still beside them (VT10). */
export const SIDE_BY_SIDE = '(min-width: 1100px) and (min-height: 500.02px)';

function matches(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

export function useMediaQuery(query: string): boolean {
  const [now, setNow] = useState(() => matches(query));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const update = () => setNow(list.matches);
    update();
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, [query]);
  return now;
}
