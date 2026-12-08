/** Whether a media query matches now, kept up to date as the window changes. */
import { useEffect, useState } from 'preact/hooks';

/** A phone held upright: Vocabulary is a full page whose bars fold away while the list scrolls (story VT17). */
export const PHONE_UPRIGHT = '(max-width: 600px) and (min-height: 500.02px)';

/**
 * A window too short for a list under bars (a phone on its side, a short laptop window): Vocabulary's bars sit beside
 * its list instead of above it (fix story S5, sizes.css). Everywhere else they sit above it and fold away (VT17).
 */
export const BARS_BESIDE_LIST = '(max-height: 500px) and (min-width: 560px)';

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
