/**
 * What the reader has chosen on the page of one word or phrase: the tab, the sentences opened, "Show all". Another
 * word or phrase starts with `first` again.
 *
 * It starts again while the page is drawn, not in an effect afterwards: an effect runs a moment after the page is on
 * the screen, and undid a press made in that moment (a saved pattern's Forms went back to Context, 25 Dec 2026).
 */
import { useMemo, useState } from 'preact/hooks';

type Next<T> = T | ((now: T) => T);

/** `of` is what the choice belongs to, such as `[row.id]`: compared as an effect's dependencies are. */
export function useStateOf<T>(of: readonly unknown[], first: T): [T, (next: Next<T>) => void] {
  const [, draw] = useState({});
  const held = useMemo(() => ({ value: first }), of);
  const set = (next: Next<T>) => {
    const value = typeof next === 'function' ? (next as (now: T) => T)(held.value) : next;
    if (Object.is(value, held.value)) return;
    held.value = value;
    draw({});
  };
  return [held.value, set];
}
